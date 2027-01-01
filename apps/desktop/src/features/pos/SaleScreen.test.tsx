import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POS_PINNED_KEY, POS_WEIGHED_LAYOUT_KEY, decodePinned, encodePinned } from '@kilo/core';
import { navigate } from '../../app/router';
import { patternOf } from './model';
import { t } from '../../i18n';
import { burst, GTIN_A } from '../../test/helpers';
import { CASHIER, makeRig, renderPos, weigh, type Rig } from '../../test/pos';

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig();
});

const tile = (id: string) => screen.findByTestId(`tile-${id}`);
const pay = () => screen.getByRole('button', { name: /^Encaisser/ });

/** Keyboard path of the swipe: focus the line group, ArrowLeft, then press the round button. */
async function swipeAction(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  action: 'swipeDiscount' | 'swipeRemove',
) {
  const line = within(screen.getByTestId('ticket-panel')).getByRole('group', { name });
  act(() => line.focus());
  await user.keyboard('{ArrowLeft}');
  await user.click(screen.getByRole('button', { name: `${t(`pos.line.${action}`)} : ${name}` }));
}

/**
 * Clicks « Récupérer le ticket » and returns the panel of the remounted till. The till is keyed to
 * remount when the banner goes, so a panel grabbed earlier would be detached.
 */
async function recoverFromBanner(user: ReturnType<typeof userEvent.setup>, banner: HTMLElement) {
  await user.click(within(banner).getByRole('button', { name: t('pos.recover.action') }));
  await waitFor(() => expect(banner).not.toBeInTheDocument());
  return within(await screen.findByTestId('ticket-panel'));
}

async function sales() {
  return rig.kilo.queries.salesOfDay('2026-01-05');
}

describe('Vente', () => {
  it('sells units, takes cash and opens the drawer', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(await tile(rig.seed.lentilles));
    const panel = screen.getByTestId('ticket-panel');
    expect(within(panel).getByText('Lentilles vertes 500 g')).toBeInTheDocument();
    expect(within(panel).getAllByText(/5,00/).length).toBeGreaterThan(0);
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    expect(await screen.findByText(/Ticket n° 1 validé/)).toBeInTheDocument();
    const [v] = await sales();
    expect(v!.sale.totalMicros).toBe(5_000_000);
    expect(v!.sale.payments).toEqual([{ method: 'cash', amountMicros: 5_000_000 }]);
    expect(rig.drawer.opens).toEqual(['sale']);
  });

  it('keeps the till closed for a cashier while the store name is not set', async () => {
    rig = await makeRig('');
    renderPos(rig, 'sale', { id: 'u-cashier', name: 'Caissier', role: 'cashier' });
    expect(await screen.findByTestId('setup-incomplete')).toBeInTheDocument();
    expect(screen.getByText(t('setup.incomplete.title'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Encaisser/ })).toBeNull();
    expect(await sales()).toHaveLength(0);
  });

  it('guides a manager to the store setup instead of opening the till', async () => {
    rig = await makeRig('');
    renderPos(rig, 'sale');
    expect(await screen.findByTestId('store-setup')).toBeInTheDocument();
    expect(screen.queryByTestId('catalogue-grid')).toBeNull();
  });

  it('scans a GTIN and adds the product', async () => {
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    burst(GTIN_A);
    expect(
      await within(screen.getByTestId('ticket-panel')).findByText('Lentilles vertes 500 g'),
    ).toBeInTheDocument();
  });

  it('weight mode records the scale reading untouched and only when stable', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.tomates));
    const panel = await screen.findByTestId('weigh-panel');
    weigh(rig, 742, false);
    const add = within(panel).getByRole('button', { name: /Ajouter|Valider/ });
    expect(add).toBeDisabled();
    weigh(rig, 742, true);
    await waitFor(() => expect(add).toBeEnabled());
    expect(within(panel).getAllByText(/0,742/).length).toBeGreaterThan(0);
    await user.click(add);
    const line = within(screen.getByTestId('ticket-panel'));
    expect(line.getAllByText(/0,742/).length).toBeGreaterThan(0);
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    const [v] = await sales();
    expect(v!.sale.lines[0]!.grossGrams).toBe(742);
    expect(v!.sale.lines[0]!.totalMicros).toBe(2_970_000);
  });

  it('bulk mode takes a container tare', async () => {
    await rig.kilo.createContainer({ code: 'BOC1', label: 'Bocal 1 L', tareGrams: 250 });
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.tomates));
    const panel = await screen.findByTestId('weigh-panel');
    await user.click(await within(panel).findByRole('radio', { name: /Bocal 1 L/ }));
    weigh(rig, 1250);
    await user.click(within(panel).getByRole('button', { name: /Ajouter|Valider/ }));
    const sale = within(screen.getByTestId('ticket-panel'));
    expect(sale.getAllByText(/1,000/).length).toBeGreaterThan(0);
    expect(sale.queryByText(/Tare/)).toBeNull();
  });

  it('offers kraft and plastic bags next to « Sans contenant » and sends their grams as the tare', async () => {
    await rig.kilo.saveBagTares({ kraftGrams: 8, plasticGrams: 3 });
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.tomates));
    const panel = await screen.findByTestId('weigh-panel');
    const radios = await within(panel).findAllByRole('radio');
    expect(radios.slice(0, 3).map((r) => r.textContent)).toEqual([
      expect.stringContaining(t('pos.weigh.noContainer')),
      expect.stringContaining(t('pos.weigh.bagKraft')),
      expect.stringContaining(t('pos.weigh.bagPlastic')),
    ]);
    await user.click(within(panel).getByRole('radio', { name: /Sac kraft/ }));
    weigh(rig, 1008);
    await user.click(within(panel).getByRole('button', { name: /Ajouter|Valider/ }));
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    const [v] = await sales();
    expect(v!.sale.lines[0]!.grossGrams).toBe(1008);
    expect(v!.sale.lines[0]!.tareGrams).toBe(8);
  });

  it('bulk mode takes a typed tare', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.tomates));
    const panel = await screen.findByTestId('weigh-panel');
    await user.type(within(panel).getByLabelText(t('pos.weigh.typedTare')), '0,412');
    weigh(rig, 1154);
    await user.click(within(panel).getByRole('button', { name: /Ajouter|Valider/ }));
    expect(within(screen.getByTestId('ticket-panel')).getAllByText(/0,742/).length).toBeGreaterThan(
      0,
    );
  });

  it('free amount on a category', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    await user.click(screen.getByRole('button', { name: t('pos.mode.free') }));
    const panel = await screen.findByTestId('free-panel');
    for (const k of ['4', ',', '5', '0'])
      await user.click(within(panel).getByRole('button', { name: k }));
    await user.click(within(panel).getByRole('button', { name: /Ajouter 4,50/ }));
    expect(within(screen.getByTestId('ticket-panel')).getAllByText(/4,50/).length).toBeGreaterThan(
      0,
    );
  });

  it.each([
    ['price', '212345000450', 4_500_000],
    ['weight', '212345000742', 2_970_000],
  ] as const)('weighed label scan with the %s layout', async (layout, d12, total) => {
    const user = userEvent.setup();
    const { unmount } = renderPos(rig, 'prices');
    await user.click(await screen.findByRole('button', { name: t('pricing.tab.manual') }));
    await user.click(await screen.findByRole('cell', { name: 'Tomates grappe' }));
    await user.type(await screen.findByLabelText(/Code article/), '12345');
    await user.click(screen.getByRole('button', { name: t('pos.labels.save') }));
    if (layout === 'weight')
      await user.click(screen.getByRole('button', { name: t('pos.labels.layout.weight') }));
    // The item code and the layout are saved asynchronously: wait for both to be stored before
    // leaving the screen, or the scan below can run against the previous layout (K-PLT-071).
    await waitFor(async () =>
      expect(await rig.kilo.queries.productByItemCode('12345')).toMatchObject({
        id: rig.seed.tomates,
      }),
    );
    if (layout === 'weight') await screen.findByText(t('pos.labels.layoutSaved'));
    unmount();
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    burst(withCheck(d12));
    const line = within(screen.getByTestId('ticket-panel'));
    expect(await line.findByText('Tomates grappe')).toBeInTheDocument();
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    const [v] = await sales();
    const l = v!.sale.lines[0]!;
    if (layout === 'price') expect(l.totalMicros).toBe(total);
    else {
      expect(l.grossGrams).toBe(742);
      expect(l.totalMicros).toBe(total);
    }
  });

  describe('weighed label of a product without catalogue price', () => {
    async function unpriced() {
      return rig.kilo.createProduct({
        name: 'Barquette fraises',
        category: 'Fruits',
        kind: 'produce',
        saleUnit: 'kg',
        vatBps: 550,
        allergens: [],
        defaultOrigin: 'France',
        itemCode: '23456',
      });
    }

    it('price label creates the line from the label amount', async () => {
      const user = userEvent.setup();
      await unpriced();
      renderPos(rig, 'sale');
      await screen.findByTestId('catalogue-grid');
      burst(withCheck('223456000350'));
      // The product has no stock: the register asks first, as for any out-of-stock sale.
      await user.click(
        await within(await screen.findByRole('dialog')).findByRole('button', {
          name: t('pos.oos.confirm'),
        }),
      );
      const panel = within(screen.getByTestId('ticket-panel'));
      expect(await panel.findByText('Barquette fraises')).toBeInTheDocument();
      expect(screen.queryByText(/n’a pas de prix/)).toBeNull();
      await user.click(pay());
      await user.click(screen.getByRole('button', { name: /Compte juste/ }));
      await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
      await screen.findByText(/validé/);
      const l = (await sales())[0]!.sale.lines[0]!;
      expect(l.totalMicros).toBe(3_500_000);
      expect(l.vatBps).toBe(550);
    });

    it('weight label is still refused', async () => {
      await unpriced();
      await rig.kilo.setSetting(POS_WEIGHED_LAYOUT_KEY, patternOf('weight'));
      renderPos(rig, 'sale');
      await screen.findByTestId('catalogue-grid');
      burst(withCheck('223456000742'));
      expect(
        await screen.findByText(t('pos.err.noPrice', { name: 'Barquette fraises' })),
      ).toBeInTheDocument();
      expect(
        within(screen.getByTestId('ticket-panel')).queryByText('Barquette fraises'),
      ).toBeNull();
    });
  });

  it('asks before selling an out-of-stock product', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    expect(await tile(rig.seed.riz)).toHaveAttribute('data-stock', 'out');
    await user.click(await tile(rig.seed.riz));
    const dlg = within(screen.getByRole('dialog'));
    expect(dlg.getByText(t('pos.oos.title'))).toBeInTheDocument();
    await user.click(dlg.getByRole('button', { name: t('pos.oos.confirm') }));
    expect(await screen.findByTestId('weigh-panel')).toBeInTheDocument();
  });

  it('cancelling the out-of-stock dialog adds nothing', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.riz));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByTestId('weigh-panel')).toBeNull();
  });

  it('cancels a line from the swipe action and keeps it visible', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await swipeAction(user, 'Lentilles vertes 500 g', 'swipeRemove');
    expect(within(screen.getByTestId('ticket-panel')).getByText('Annulée')).toBeInTheDocument();
  });

  it('has no line selection, no trash icon and no per-line button bar', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    const panel = within(screen.getByTestId('ticket-panel'));
    const line = panel.getByRole('group', { name: 'Lentilles vertes 500 g' });
    await user.click(line);
    expect(screen.queryByRole('button', { name: t('pos.line.cancel') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('pos.line.discount') })).toBeNull();
    expect(line).toHaveAttribute('data-open', 'false');
    // Closed: the two round buttons are out of the tab order.
    expect(panel.getByRole('button', { name: /Supprimer : / })).toHaveAttribute('tabindex', '-1');
  });

  it('shows only the product name on the ticket line', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.tomates));
    const panel = await screen.findByTestId('weigh-panel');
    weigh(rig, 1250);
    await user.click(within(panel).getByRole('button', { name: /Ajouter|Valider/ }));
    const ticket = within(screen.getByTestId('ticket-panel'));
    expect(ticket.getByText(/^Tomates/)).toBeInTheDocument();
    expect(ticket.queryByText(/Tare/)).toBeNull();
    expect(ticket.queryByText(/Origine/)).toBeNull();
    expect(ticket.queryByText(/×/)).toBeNull();
    expect(ticket.getAllByText(/1,250/).length).toBeGreaterThan(0);
  });

  it('applies a percent discount to the ticket', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(screen.getByRole('button', { name: /^Remise$/ }));
    const dlg = within(screen.getByRole('dialog'));
    await user.click(dlg.getByRole('button', { name: '1' }));
    await user.click(dlg.getByRole('button', { name: '0' }));
    await user.click(dlg.getByRole('button', { name: /Appliquer/ }));
    expect(await screen.findByText(/−0,25/)).toBeInTheDocument();
    expect(pay()).toHaveTextContent('2,25');
  });

  it('applies a line discount from the swipe action', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await swipeAction(user, 'Lentilles vertes 500 g', 'swipeDiscount');
    const dlg = within(screen.getByRole('dialog'));
    await user.click(dlg.getByRole('button', { name: 'Montant' }));
    await user.click(dlg.getByRole('button', { name: '1' }));
    await user.click(dlg.getByRole('button', { name: /Appliquer/ }));
    expect(pay()).toHaveTextContent('1,50');
  });

  it('holds a ticket and resumes it', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(screen.getByRole('button', { name: /En attente$/ }));
    expect(await screen.findByText('Ticket vide')).toBeInTheDocument();
    expect((await rig.drafts.list()).length).toBe(1);
    await user.click(await screen.findByRole('button', { name: /En attente \(1\)/ }));
    await user.click(await screen.findByRole('button', { name: /Reprendre/ }));
    expect(
      await within(screen.getByTestId('ticket-panel')).findByText('Lentilles vertes 500 g'),
    ).toBeInTheDocument();
    expect((await rig.drafts.list()).length).toBe(0);
  });

  it('abandons a ticket with lines and records it', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(screen.getByRole('button', { name: t('pos.abandon') }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: t('pos.abandon.confirm') }),
    );
    await screen.findByText(t('pos.abandon.done'));
    const events = await rig.store.byType('sale.abandoned');
    expect(events).toHaveLength(1);
  });

  it('split payment: card part then cash for the rest', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(await tile(rig.seed.lentilles));
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: t('pos.pay.split') }));
    const dlg = within(screen.getByRole('dialog'));
    await user.click(dlg.getByRole('button', { name: '2' }));
    await user.click(dlg.getByRole('button', { name: /Ajouter 2,00/ }));
    expect(await screen.findByText(/Reste à payer : 3,00/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    const [v] = await sales();
    expect(v!.sale.payments).toEqual([
      { method: 'card', amountMicros: 2_000_000 },
      { method: 'cash', amountMicros: 3_000_000 },
    ]);
  });

  it('pays by card without opening the drawer, and prints the ticket on request', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(pay());
    await user.click(screen.getByRole('switch', { name: t('pos.pay.print') }));
    await user.click(screen.getByRole('button', { name: 'Carte' }));
    await user.click(screen.getByRole('button', { name: 'Paiement accepté' }));
    await screen.findByText(/validé/);
    expect(rig.drawer.opens).toEqual([]);
    expect(rig.printer.printed).toHaveLength(1);
    expect(rig.printer.printed[0]!.totalInclVat).toBe(2_500_000);
  });

  it('does not print by default', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: 'Chèque' }));
    await user.click(screen.getByRole('button', { name: 'Chèque reçu' }));
    await screen.findByText(/validé/);
    expect(rig.printer.printed).toHaveLength(0);
  });

  it('keeps both pins when a second tile is tapped before the first pin is read back', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    await user.click(screen.getByRole('button', { name: t('pos.pin.edit') }));
    const first = await tile(rig.seed.lentilles);
    const second = await tile(rig.seed.riz);
    // No await between the two taps: the screen has not re-read the first write yet.
    fireEvent.click(first);
    fireEvent.click(second);
    await waitFor(async () =>
      expect(decodePinned((await rig.kilo.queries.settings())['pos.pinned'])).toEqual([
        rig.seed.lentilles,
        rig.seed.riz,
      ]),
    );
  });

  it('manager pins a tile; the cashier sees it', async () => {
    const user = userEvent.setup();
    const { unmount } = renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    await user.click(screen.getByRole('button', { name: t('pos.pin.edit') }));
    await user.click(await tile(rig.seed.lentilles));
    expect(
      await within(screen.getByTestId('pinned-zone')).findByText('Lentilles vertes 500 g'),
    ).toBeInTheDocument();
    await waitFor(async () =>
      expect(decodePinned((await rig.kilo.queries.settings())['pos.pinned'])).toEqual([
        rig.seed.lentilles,
      ]),
    );
    expect(localStorage.getItem('kilo.pos.settings')).toBeNull();
    unmount();
    renderPos(rig, 'sale', CASHIER);
    expect(
      await within(await screen.findByTestId('pinned-zone')).findByText('Lentilles vertes 500 g'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('pos.pin.edit') })).toBeNull();
  });

  it('pin edit on then off: tapping a tile adds a line again and leaves no stroke', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    const edit = await screen.findByRole('button', { name: t('pos.pin.edit') });
    await user.click(edit);
    expect(edit).toHaveAttribute('aria-pressed', 'true');
    await user.click(edit);
    expect(edit).toHaveAttribute('aria-pressed', 'false');
    const lentilles = await tile(rig.seed.lentilles);
    await user.click(lentilles);
    expect(
      await within(screen.getByTestId('ticket-panel')).findByText('Lentilles vertes 500 g'),
    ).toBeInTheDocument();
    expect(await screen.findByTestId('pinned-zone')).not.toHaveTextContent('Lentilles');
    expect(lentilles).not.toHaveClass('is-selected');
  });

  it('cash received above the total: records received and change, prints both, Z stays net', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(await tile(rig.seed.lentilles));
    await user.click(pay());
    await user.click(screen.getByRole('switch', { name: t('pos.pay.print') }));
    await user.click(screen.getByRole('button', { name: /^20,00/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    expect(await screen.findByText(/rendu : 15,00/)).toBeInTheDocument();
    const [v] = await sales();
    expect(v!.sale.payments).toEqual([{ method: 'cash', amountMicros: 20_000_000 }]);
    expect(v!.sale.changeMicros).toBe(15_000_000);
    const doc = rig.printer.printed[0]!;
    expect(doc.payments).toEqual([{ method: 'Espèces', amount: 20_000_000 }]);
    expect(doc.changeGiven).toBe(15_000_000);
    const z = await rig.kilo.queries.zPreview('2026-01-05');
    expect(z.byMethod.find((m) => m.method === 'cash')!.netMicros).toBe(5_000_000);
  });

  it('ticket numbering continues across a Z (one unbroken sequence per register)', async () => {
    await rig.kilo.completeSale({
      lines: [{ kind: 'unit', productId: rig.seed.lentilles, quantityMilli: 1000 }],
      payments: [{ method: 'cash', amountMicros: 2_500_000 }],
    });
    const { unmount } = renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    await waitFor(() =>
      expect(within(screen.getByTestId('ticket-panel')).getByText('Ticket 2')).toBeInTheDocument(),
    );
    unmount();
    await rig.kilo.closeDay(2_500_000, 0, '2026-01-05');
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    await waitFor(() =>
      expect(within(screen.getByTestId('ticket-panel')).getByText('Ticket 2')).toBeInTheDocument(),
    );
  });

  it('a reload mid-ticket records one sale.abandoned (interrupted) and tells the cashier', async () => {
    const user = userEvent.setup();
    const first = renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () => expect(await rig.drafts.loadOpen()).not.toBeNull());
    first.unmount();
    renderPos(rig, 'sale');
    expect(await screen.findByText(t('pos.open.recovered'))).toBeInTheDocument();
    const abandoned = await rig.store.byType('sale.abandoned');
    expect(abandoned).toHaveLength(1);
    expect(abandoned[0]!.payload.reason).toBe('interrupted');
    expect(await rig.drafts.loadOpen()).toBeNull();
  });

  it('navigating away and back keeps the same open ticket, then completing it clears the slot', async () => {
    const user = userEvent.setup();
    const first = renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () => expect((await rig.drafts.loadOpen())?.draft.lines).toHaveLength(1));
    const id = (await rig.drafts.loadOpen())!.id;
    void first;
    act(() => navigate('returns')); // SaleScreen unmounts, the session goes on
    await waitFor(() => expect(screen.queryByTestId('ticket-panel')).toBeNull());
    act(() => navigate('sale'));
    const panel = await screen.findByTestId('ticket-panel');
    expect(await within(panel).findByText('Lentilles vertes 500 g')).toBeInTheDocument();
    expect(within(panel).getAllByText(/5,00/).length).toBeGreaterThan(0);
    expect((await rig.drafts.loadOpen())!.id).toBe(id);
    expect(await rig.store.byType('sale.abandoned')).toHaveLength(0);
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    await waitFor(async () => expect(await rig.drafts.loadOpen()).toBeNull());
    expect((await sales())[0]!.sale.id).toBe(id);
  });

  it('a new ticket never silently overwrites another persisted open ticket', async () => {
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    const other = await rig.drafts.saveOpen({
      lines: [{ kind: 'free', categoryId: 'x', amountMicros: 1_000_000, vatBps: 550 }],
    });
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () => expect((await rig.drafts.loadOpen())!.id).not.toBe(other.id));
    const abandoned = await rig.store.byType('sale.abandoned');
    expect(abandoned).toHaveLength(1);
    expect(abandoned[0]!.payload.reason).toBe('interrupted');
  });

  it('a slow draft store and two quick adds: 0 sale.abandoned, then one sale under the first id', async () => {
    const slow = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 25));
    const save = rig.drafts.saveOpen.bind(rig.drafts);
    const load = rig.drafts.loadOpen.bind(rig.drafts);
    vi.spyOn(rig.drafts, 'saveOpen').mockImplementation(async (d) => slow(await save(d)));
    vi.spyOn(rig.drafts, 'loadOpen').mockImplementation(async () => slow(await load()));
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    await user.click(await tile(rig.seed.lentilles));
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () =>
      expect((await load())?.draft.lines[0]).toMatchObject({ quantityMilli: 2000 }),
    );
    const id = (await load())!.id;
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    expect(await rig.store.byType('sale.abandoned')).toHaveLength(0);
    const all = await sales();
    expect(all).toHaveLength(1);
    expect(all[0]!.sale.id).toBe(id);
  });

  it('warns while saving the open ticket fails, and clears the warning on the next success', async () => {
    const save = rig.drafts.saveOpen.bind(rig.drafts);
    let fail = true;
    vi.spyOn(rig.drafts, 'saveOpen').mockImplementation(async (d) => {
      if (fail) throw new Error('disk full');
      return save(d);
    });
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    expect(await screen.findByText(/Ticket en cours non protégé/)).toBeInTheDocument();
    fail = false;
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(() => expect(screen.queryByText(/Ticket en cours non protégé/)).toBeNull());
  });

  it('warns a manager that legal mentions are missing, not a cashier', async () => {
    const { unmount } = renderPos(rig, 'sale');
    expect(await screen.findByText(/Mentions légales manquantes/)).toBeInTheDocument();
    unmount();
    renderPos(rig, 'sale', CASHIER);
    await screen.findByTestId('catalogue-grid');
    expect(screen.queryByText(/Mentions légales manquantes/)).toBeNull();
  });

  it('cancelling a held ticket writes the abandon before removing the draft', async () => {
    await rig.drafts.hold({
      lines: [{ kind: 'unit' as const, productId: rig.seed.lentilles, quantityMilli: 1000 }],
    });
    const resume = rig.drafts.resume.bind(rig.drafts);
    const abandonedWhenRemoved: number[] = [];
    vi.spyOn(rig.drafts, 'resume').mockImplementation(async (id) => {
      abandonedWhenRemoved.push((await rig.store.byType('sale.abandoned')).length);
      return resume(id);
    });
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    await user.click(await screen.findByRole('button', { name: /En attente \(1\)/ }));
    await user.click(await screen.findByRole('button', { name: 'Annuler le ticket 1' }));
    await user.click(
      within(await screen.findByRole('dialog', { name: t('pos.held.cancel.title') })).getByRole(
        'button',
        { name: t('pos.held.cancel.confirm') },
      ),
    );
    await waitFor(async () => expect(await rig.drafts.list()).toHaveLength(0));
    expect(abandonedWhenRemoved).toEqual([1]);
    expect(await rig.store.byType('sale.abandoned')).toHaveLength(1);
  });

  it('recovers the interrupted ticket from the banner, flagging a changed price', async () => {
    const user = userEvent.setup();
    const first = renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () => expect(await rig.drafts.loadOpen()).not.toBeNull());
    first.unmount();
    await rig.kilo.setManualPrice(rig.seed.lentilles, 3_100_000);
    renderPos(rig, 'sale');
    const banner = await screen.findByTestId('recover-banner');
    expect(within(banner).queryByRole('button', { name: t('common.ok') })).toBeNull();
    expect(within(banner).getByTestId('provisional-m815')).toBeInTheDocument();
    const ticket = await recoverFromBanner(user, banner);
    expect(await ticket.findByText('Lentilles vertes 500 g')).toBeInTheDocument();
    expect(ticket.getByText(t('pos.line.priceChanged'))).toBeInTheDocument();
    expect(screen.queryByTestId('recover-banner')).toBeNull();
    expect(await rig.store.byType('sale.recovered')).toHaveLength(1);
    expect((await rig.drafts.loadOpen())?.draft.lines).toHaveLength(1);
  });

  it('flags only the outdated lines of the recovered ticket, and no later ticket', async () => {
    const user = userEvent.setup();
    const first = renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () => expect(await rig.drafts.loadOpen()).not.toBeNull());
    first.unmount();
    await rig.kilo.setManualPrice(rig.seed.lentilles, 3_100_000);
    renderPos(rig, 'sale');
    const banner = await screen.findByTestId('recover-banner');
    const ticket = await recoverFromBanner(user, banner);
    await ticket.findByText(t('pos.line.priceChanged'));
    // Same product added again: a new line at the current price, not flagged.
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(() => expect(ticket.getAllByText('Lentilles vertes 500 g')).toHaveLength(2));
    expect(ticket.getAllByText(t('pos.line.priceChanged'))).toHaveLength(1);
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    await user.click(await tile(rig.seed.lentilles));
    expect(await ticket.findByText('Lentilles vertes 500 g')).toBeInTheDocument();
    expect(ticket.queryByText(t('pos.line.priceChanged'))).toBeNull();
  });

  it('drops the marker when the recovered ticket is abandoned', async () => {
    const user = userEvent.setup();
    const first = renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () => expect(await rig.drafts.loadOpen()).not.toBeNull());
    first.unmount();
    await rig.kilo.setManualPrice(rig.seed.lentilles, 3_100_000);
    renderPos(rig, 'sale');
    const banner = await screen.findByTestId('recover-banner');
    const ticket = await recoverFromBanner(user, banner);
    await ticket.findByText(t('pos.line.priceChanged'));
    await user.click(screen.getByRole('button', { name: t('pos.abandon') }));
    await user.click(screen.getByRole('button', { name: t('pos.abandon.confirm') }));
    await waitFor(() => expect(ticket.queryByText('Lentilles vertes 500 g')).toBeNull());
    await user.click(await tile(rig.seed.lentilles));
    expect(await ticket.findByText('Lentilles vertes 500 g')).toBeInTheDocument();
    expect(ticket.queryByText(t('pos.line.priceChanged'))).toBeNull();
  });

  it('keeps the marker while the recovered ticket is held, then resumed', async () => {
    const user = userEvent.setup();
    const first = renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () => expect(await rig.drafts.loadOpen()).not.toBeNull());
    first.unmount();
    await rig.kilo.setManualPrice(rig.seed.lentilles, 3_100_000);
    renderPos(rig, 'sale');
    const banner = await screen.findByTestId('recover-banner');
    const ticket = await recoverFromBanner(user, banner);
    await ticket.findByText(t('pos.line.priceChanged'));
    await user.click(ticket.getByRole('button', { name: 'En attente' }));
    await waitFor(() => expect(ticket.queryByText('Lentilles vertes 500 g')).toBeNull());
    await user.click(await screen.findByRole('button', { name: /En attente \(1\)/ }));
    await user.click(await screen.findByRole('button', { name: /^Reprendre le ticket/ }));
    expect(await ticket.findByText(t('pos.line.priceChanged'))).toBeInTheDocument();
  });

  it('brings a ticket abandoned at 3,75 € back at 3,75 €, cancelled line and discounts kept', async () => {
    const user = userEvent.setup();
    const line = { kind: 'unit' as const, productId: rig.seed.lentilles };
    await rig.drafts.saveOpen({
      lines: [
        { ...line, quantityMilli: 1000 },
        { ...line, quantityMilli: 4000, discount: { type: 'percent', bps: 5000 } },
      ],
      cancelledLineIndexes: [0],
      discount: { type: 'percent', bps: 2500 },
    });
    renderPos(rig, 'sale');
    const banner = await screen.findByTestId('recover-banner');
    expect(banner).toHaveTextContent(/3,75/);
    const ticket = await recoverFromBanner(user, banner);
    expect(await ticket.findByText('Annulée')).toBeInTheDocument();
    expect(ticket.getAllByText('Lentilles vertes 500 g')).toHaveLength(2);
    expect(pay()).toHaveTextContent(/3,75/);
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    const all = await sales();
    expect(all).toHaveLength(1);
    expect(all[0]!.sale.totalMicros).toBe(3_750_000);
  });

  it('ignores the interrupted ticket: the banner goes, the till stays empty', async () => {
    const user = userEvent.setup();
    const first = renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () => expect(await rig.drafts.loadOpen()).not.toBeNull());
    first.unmount();
    renderPos(rig, 'sale');
    const banner = await screen.findByTestId('recover-banner');
    await user.click(within(banner).getByRole('button', { name: t('pos.recover.dismiss') }));
    expect(screen.queryByTestId('recover-banner')).toBeNull();
    expect(
      within(screen.getByTestId('ticket-panel')).queryByText('Lentilles vertes 500 g'),
    ).toBeNull();
    expect(await rig.store.byType('sale.recovered')).toHaveLength(0);
  });

  it('shows a French banner when another ticket is already open', async () => {
    const user = userEvent.setup();
    const first = renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () => expect(await rig.drafts.loadOpen()).not.toBeNull());
    first.unmount();
    renderPos(rig, 'sale');
    const banner = await screen.findByTestId('recover-banner');
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () => expect(await rig.drafts.loadOpen()).not.toBeNull());
    await user.click(within(banner).getByRole('button', { name: t('pos.recover.action') }));
    expect(await within(banner).findByRole('alert')).toHaveTextContent(
      t('error.open_ticket_conflict'),
    );
  });

  it('a completed ticket leaves nothing to recover', async () => {
    const user = userEvent.setup();
    const first = renderPos(rig, 'sale');
    await user.click(await tile(rig.seed.lentilles));
    await waitFor(async () => expect(await rig.drafts.loadOpen()).not.toBeNull());
    await user.click(pay());
    await user.click(screen.getByRole('button', { name: /Compte juste/ }));
    await user.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    await screen.findByText(/validé/);
    await waitFor(async () => expect(await rig.drafts.loadOpen()).toBeNull());
    first.unmount();
    renderPos(rig, 'sale');
    await screen.findByTestId('catalogue-grid');
    expect(screen.queryByText(t('pos.open.recovered'))).toBeNull();
    expect(await rig.store.byType('sale.abandoned')).toHaveLength(0);
    expect(await sales()).toHaveLength(1);
  });

  it('the grid does not reorder and the pinned zone does not move while a ticket is open', async () => {
    const k = rig.kilo;
    await k.setSetting(POS_PINNED_KEY, encodePinned([rig.seed.tomates, rig.seed.lentilles]));
    const user = userEvent.setup();
    renderPos(rig, 'sale');
    const grid = await screen.findByTestId('catalogue-grid');
    const pinnedZone = await screen.findByTestId('pinned-zone');
    const tiles = (zone: HTMLElement) =>
      within(zone)
        .getAllByTestId(/^tile-/)
        .map((e) => e.dataset.testid);
    await waitFor(() => expect(tiles(pinnedZone)).toHaveLength(2));
    const before = tiles(grid);
    const pinnedBefore = tiles(pinnedZone);
    await user.click(await within(grid).findByTestId(`tile-${rig.seed.lentilles}`));

    // Something that would sort first and reorder an unfrozen grid: a new priced product whose
    // name sorts before every other one, and a price change on an existing product.
    let newId = '';
    await act(async () => {
      const p = await k.createProduct({
        name: 'Aaa nouveau',
        category: 'Épicerie',
        kind: 'packaged',
        saleUnit: 'piece',
        vatBps: 550,
        allergens: [],
      });
      newId = p.id;
      await k.setManualPrice(newId, 1_000_000);
      await k.setManualPrice(rig.seed.riz, 6_500_000);
    });
    // The catalogue did refresh: the new product is there, after the frozen order.
    const newTile = await within(grid).findByTestId(`tile-${newId}`);
    expect(newTile).toBeInTheDocument();
    expect(tiles(grid).slice(0, before.length)).toEqual(before);
    expect(tiles(grid).indexOf(`tile-${newId}`)).toBe(before.length);
    expect(tiles(pinnedZone)).toEqual(pinnedBefore);
  });
});

/** Appends the EAN-13 check digit to 12 digits. */
function withCheck(d12: string): string {
  let s = 0;
  for (let i = 0; i < 12; i++) s += Number(d12[i]) * (i % 2 === 0 ? 1 : 3);
  return d12 + String((10 - (s % 10)) % 10);
}
