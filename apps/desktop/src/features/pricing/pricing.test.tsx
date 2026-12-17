import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryEventStore, type Kilo } from '@kilo/db';
import { App } from '../../App';
import { t } from '../../i18n';
import { CLOCK, MANAGER, makeStore } from '../../test/helpers';
import { CASHIER, managerKilo } from '../../test/pos';
import { bpsText, costChangeText, parseBps, ppmPercent } from './model';

interface Rig {
  store: MemoryEventStore;
  kilo: Kilo;
  lentils: string;
  tomatoes: string;
  supplier: string;
}

async function makeRig(): Promise<Rig> {
  const store = makeStore();
  const kilo = managerKilo(store);
  const supplier = await kilo.createSupplier({ name: 'Terres du Sud' });
  const mk = (name: string, lossBps: number) =>
    kilo.createProduct({
      name,
      category: 'Vrac',
      kind: 'bulk',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
      lossBps,
    });
  const lentils = await mk('Lentilles vertes vrac', 200);
  const tomatoes = await mk('Tomates grappe', 800);
  await kilo.savePriceRule({
    level: 'product',
    targetId: lentils.id,
    targetMarginBps: 3500,
    floorMarginBps: 2500,
  });
  await kilo.savePriceRule({
    level: 'product',
    targetId: tomatoes.id,
    targetMarginBps: 3000,
    floorMarginBps: 2000,
  });
  return { store, kilo, lentils: lentils.id, tomatoes: tomatoes.id, supplier: supplier.id };
}

/** A delivery of both products: each gets a proposal waiting for the manager. */
async function deliver(rig: Rig) {
  const { kilo } = rig;
  const spL = await kilo.createSupplierProduct({
    supplierId: rig.supplier,
    productId: rig.lentils,
    packSizeGrams: 10_000,
    purchasePriceHtMicros: 38_000_000,
  });
  const spT = await kilo.createSupplierProduct({
    supplierId: rig.supplier,
    productId: rig.tomatoes,
    packSizeGrams: 6_000,
    purchasePriceHtMicros: 14_400_000,
  });
  const d = await kilo.openDelivery({
    supplierId: rig.supplier,
    number: 'BL-1',
    date: '2026-01-05',
  });
  for (const [sp, price, lot] of [
    [spL.id, 38_000_000, 'L1'],
    [spT.id, 14_400_000, 'T1'],
  ] as const)
    await kilo.addLine(d.id, {
      supplierProductId: sp,
      packCount: 1,
      priceMicros: price,
      expiry: '2026-12-31',
      lotNumber: lot,
    });
  const r = await kilo.validateDelivery(d.id);
  expect(r.ok).toBe(true);
}

function renderPrices(rig: Rig, user = MANAGER) {
  window.location.hash = '#/prices';
  return render(<App store={rig.store} clock={CLOCK} initialUser={user} />);
}

let rig: Rig;
beforeEach(async () => {
  localStorage.clear();
  rig = await makeRig();
});

describe('percent helpers', () => {
  it('formats and parses with integers', () => {
    expect(bpsText(3000)).toBe('30');
    expect(bpsText(550)).toBe('5,5');
    expect(parseBps('5,5')).toBe(550);
    expect(parseBps('30')).toBe(3000);
    expect(parseBps('abc')).toBeNull();
    expect(ppmPercent(350_664)).toBe('35,07 %');
    expect(costChangeText(2_000_000, 2_100_000)).toBe('+5,0 %');
  });
});

describe('Prix: default tab', () => {
  it('opens on the editable price table; the calculator is the second tab', async () => {
    renderPrices(rig);
    expect(
      (await screen.findAllByRole('button', { name: /Modifier le prix de/ })).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByLabelText(t('pricing.calc.parcel'))).toBeNull();
    const tabs = screen.getAllByRole('button', {
      name: new RegExp(`^(${t('pricing.tab.manual')}|${t('pricing.tab.calc')})$`),
    });
    expect(tabs.map((b) => b.textContent)).toEqual([
      t('pricing.tab.manual'),
      t('pricing.tab.calc'),
    ]);
  });
});

describe('Prix: calculator', () => {
  it('reproduces lentils 6,30 € and tomatoes 3,95 €, and validates in four interactions', async () => {
    const user = userEvent.setup();
    let steps = 0;
    renderPrices(rig);
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.calc') }));
    const lab = await screen.findByLabelText(t('pricing.calc.parcel'));
    // Lentils: the first product, loss 2 % prefilled.
    expect(screen.getByLabelText(t('pricing.calc.loss'))).toHaveValue('2');
    await user.type(lab, '38');
    steps++;
    await user.type(screen.getByLabelText(/Quantité nette/), '10');
    steps++;
    const breakdown = await screen.findByTestId('price-breakdown');
    expect(within(breakdown).getByText(/6,30\s*€/)).toBeInTheDocument();
    expect(within(breakdown).getByText(/35,\d\d %/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Valider ce prix/ }));
    steps++;
    await screen.findByText(/Prix de « Lentilles vertes vrac » validé : 6,30/);
    expect((await rig.kilo.queries.priceOf(rig.lentils))!.priceTtcMicros).toBe(6_300_000);
    // Product change counts as one interaction too: four at most for a product other than the first.
    expect(steps).toBe(3);
    await user.selectOptions(screen.getByLabelText(t('pricing.calc.product')), rig.tomatoes);
    await user.type(screen.getByLabelText(t('pricing.calc.parcel')), '14,40');
    await user.type(screen.getByLabelText(/Quantité nette/), '6');
    const b2 = await screen.findByTestId('price-breakdown');
    expect(within(b2).getByText(/3,95\s*€/)).toBeInTheDocument();
  });

  it('prefills the approach rate from the supplier', async () => {
    await rig.kilo.saveApproachRate(rig.supplier, 250);
    renderPrices(rig);
    await userEvent.click(await screen.findByRole('button', { name: t('pricing.tab.calc') }));
    await screen.findByLabelText(t('pricing.calc.parcel'));
    await waitFor(() =>
      expect(screen.getByLabelText(t('pricing.calc.approach'))).toHaveValue('2,5'),
    );
  });
});

describe('Prix: queue', () => {
  it('shows « aucun » as the current price of a product that has none yet', async () => {
    await deliver(rig);
    const user = userEvent.setup();
    renderPrices(rig);
    await user.click(
      await screen.findByRole('button', { name: t('pricing.tab.queueCount', { count: 2 }) }),
    );
    const card = await screen.findByTestId('review-Tomates grappe');
    expect(within(card).getByText('aucun')).toBeInTheDocument();
    expect(within(card).queryByText(/^0,00\s*€/)).toBeNull();
  });

  it('shows the count on the nav and in the tab, then accepts a proposal', async () => {
    await deliver(rig);
    const user = userEvent.setup();
    renderPrices(rig);
    await user.click(
      await screen.findByRole('button', { name: t('pricing.tab.queueCount', { count: 2 }) }),
    );
    const card = await screen.findByTestId('review-Lentilles vertes vrac');
    await user.click(within(card).getByRole('button', { name: t('pricing.queue.accept') }));
    await screen.findByText(/Prix de « Lentilles vertes vrac » validé/);
    expect((await rig.kilo.queries.priceOf(rig.lentils))!.priceTtcMicros).toBe(6_300_000);
    expect(await rig.kilo.queries.pendingProposals()).toHaveLength(1);
  });

  it('still confirms the last proposal accepted, over the empty state', async () => {
    await deliver(rig);
    const user = userEvent.setup();
    renderPrices(rig);
    await user.click(await screen.findByRole('button', { name: /Prix à valider/ }));
    for (const name of ['Lentilles vertes vrac', 'Tomates grappe']) {
      const card = await screen.findByTestId(`review-${name}`);
      await user.click(within(card).getByRole('button', { name: t('pricing.queue.accept') }));
      await screen.findByText(new RegExp(`Prix de « ${name} » validé`));
    }
    expect(await screen.findByText(t('empty.prices.title'))).toBeInTheDocument();
    expect(screen.getByText(/Prix de « Tomates grappe » validé/)).toBeInTheDocument();
  });

  it('adjusts a price, and refuses one under the floor with the minimum', async () => {
    await deliver(rig);
    const user = userEvent.setup();
    renderPrices(rig);
    await user.click(await screen.findByRole('button', { name: /Prix à valider/ }));
    const card = await screen.findByTestId('review-Tomates grappe');
    await user.click(within(card).getByRole('button', { name: t('pricing.queue.adjust') }));
    const input = within(card).getByLabelText(t('pricing.queue.newPrice'));
    await user.clear(input);
    await user.type(input, '1');
    await user.click(within(card).getByRole('button', { name: t('pricing.queue.apply') }));
    expect(await within(card).findByText(/Prix minimal : 3,\d\d/)).toBeInTheDocument();
    expect(await rig.kilo.queries.priceOf(rig.tomatoes)).toBeNull();
    await user.clear(input);
    await user.type(input, '4,20');
    await user.click(within(card).getByRole('button', { name: t('pricing.queue.apply') }));
    await screen.findByText(/Prix de « Tomates grappe » validé : 4,20/);
    expect((await rig.kilo.queries.priceOf(rig.tomatoes))!.priceTtcMicros).toBe(4_200_000);
  });

  it('ignores a proposal with a reason', async () => {
    await deliver(rig);
    const user = userEvent.setup();
    renderPrices(rig);
    await user.click(await screen.findByRole('button', { name: /Prix à valider/ }));
    await user.type(await screen.findByLabelText(t('pricing.queue.reason')), 'Prix d’appel');
    const card = await screen.findByTestId('review-Tomates grappe');
    await user.click(within(card).getByRole('button', { name: t('pricing.queue.ignore') }));
    await screen.findByText(/Proposition de « Tomates grappe » ignorée/);
    const pending = await rig.kilo.queries.pendingProposals();
    expect(pending.map((p) => p.productName)).toEqual(['Lentilles vertes vrac']);
    const all = await rig.kilo.queries.costHistory(rig.tomatoes);
    expect(all[0]!.status).toBe('ignored');
  });
});

describe('Prix: rules', () => {
  it('saves the store rule and the approach rate, and validates input', async () => {
    const user = userEvent.setup();
    renderPrices(rig);
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.rules') }));
    const target = await screen.findByLabelText(t('pricing.rules.target'));
    await user.clear(target);
    await user.type(target, '10');
    await user.click(screen.getByRole('button', { name: /0,10/ }));
    expect(await screen.findByText(t('pricing.err.floorAboveTarget'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('pricing.rules.save') })).toBeDisabled();
    const floor = screen.getByLabelText(t('pricing.rules.floor'));
    await user.clear(floor);
    await user.type(floor, '5');
    await user.click(screen.getByRole('button', { name: t('pricing.rules.save') }));
    await screen.findByText(t('pricing.rules.saved'));
    await waitFor(async () =>
      expect(await rig.kilo.queries.effectiveRule(rig.lentils)).toMatchObject({
        targetMarginBps: 3500,
      }),
    );
    const sup = screen.getByLabelText(t('pricing.calc.approach'));
    await user.clear(sup);
    await user.type(sup, '3');
    await user.click(screen.getByRole('button', { name: t('pricing.approach.save') }));
    await screen.findByText(t('pricing.approach.saved'));
    expect(await rig.kilo.queries.approachRate(rig.supplier)).toBe(300);
  });

  it('saves the loss of a product', async () => {
    const user = userEvent.setup();
    renderPrices(rig);
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.rules') }));
    const loss = await screen.findByLabelText(t('pricing.calc.loss'));
    await user.clear(loss);
    await user.type(loss, '3');
    await user.click(screen.getByRole('button', { name: t('pricing.loss.save') }));
    await screen.findByText(t('pricing.loss.saved'));
    const s = await rig.kilo.state();
    expect(s.products.get(rig.lentils)!.lossBps).toBe(300);
  });
});

describe('Prix: history', () => {
  it('lists costs, validated prices and weekly margin', async () => {
    await deliver(rig);
    await rig.kilo.acceptProposal((await rig.kilo.queries.pendingProposals())[0]!.proposalId);
    const user = userEvent.setup();
    renderPrices(rig);
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.history') }));
    expect(await screen.findByText(t('pricing.history.costs'))).toBeInTheDocument();
    expect((await screen.findAllByText(/3,8776/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/6,30/).length).toBeGreaterThan(0);
    expect(screen.getByText(t('pricing.history.weeks'))).toBeInTheDocument();
  });
});

describe('Prix: access', () => {
  it('is denied to the cashier', async () => {
    renderPrices(rig, CASHIER);
    expect(await screen.findByText(t('auth.denied.title'))).toBeInTheDocument();
  });
});
