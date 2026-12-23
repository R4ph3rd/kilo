import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { todayParis } from '../../lib/format';
import { seedDelivered } from '../../test/delivered';
import { createKilo } from '@kilo/db';
import { CLOCK, makeStore, renderApp, seedKilo } from '../../test/helpers';

function inDays(n: number): string {
  const d = new Date(todayParis() + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

describe('Stock screen', () => {
  it('lists stock per product with the nearest expiry', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    renderApp(store, 'stock');
    const row = (await screen.findByRole('cell', { name: 'Lentilles vertes 500 g' })).closest(
      'tr',
    )!;
    expect(within(row).getByText('24 pièces')).toBeInTheDocument();
    expect(within(row).getByText('18/08/2027')).toBeInTheDocument();
  });

  it('shows the empty state without stock', async () => {
    renderApp(makeStore(), 'stock');
    expect(
      await screen.findByRole('heading', { name: t('empty.stock.title') }),
    ).toBeInTheDocument();
  });

  it('warns about lots close to their date limit, and past ones', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store), [inDays(2), inDays(-1)]);
    renderApp(store, 'stock');
    const banner = await screen.findByText(t('stock.alerts.title', { count: 2, days: 3 }));
    expect(banner).toBeInTheDocument();
    expect(screen.getByText(/Lentilles vertes 500 g, lot LOT1 : J-2/)).toBeInTheDocument();
    expect(screen.getByText(/dépassée de 1 j/)).toBeInTheDocument();
  });

  it('records a loss against a lot', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    await seedDelivered(kilo);
    const user = userEvent.setup();
    renderApp(store, 'stock');
    await user.click(
      await screen.findByRole('button', {
        name: t('stock.loss.openFor', { product: 'Lentilles vertes 500 g' }),
      }),
    );
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: t('stock.loss.confirm') }));
    expect(await dialog.findByText(t('stock.loss.err.qty'))).toBeInTheDocument();
    await user.type(dialog.getByLabelText(t('stock.loss.qty.piece')), '2');
    await user.click(dialog.getByRole('button', { name: t('stock.loss.confirm') }));
    expect(await dialog.findByText(t('stock.loss.err.reason'))).toBeInTheDocument();
    await user.type(dialog.getByLabelText(t('stock.loss.reason')), 'Sachet percé');
    await user.click(dialog.getByRole('button', { name: t('stock.loss.confirm') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('22 pièces')).toBeInTheDocument();
    const [p] = await kilo.queries.stockByProduct();
    expect(p!.quantity).toBe(22_000);
  });

  it('refuses a loss larger than the lot', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'stock');
    await user.click(
      await screen.findByRole('button', {
        name: t('stock.loss.openFor', { product: 'Lentilles vertes 500 g' }),
      }),
    );
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText(t('stock.loss.qty.piece')), '50');
    await user.type(dialog.getByLabelText(t('stock.loss.reason')), 'Test');
    await user.click(dialog.getByRole('button', { name: t('stock.loss.confirm') }));
    expect(await dialog.findByText(t('stock.loss.err.insufficient'))).toBeInTheDocument();
  });

  it('creates a bin, fills it and shows its card', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'stock');
    await user.type(await screen.findByLabelText(t('stock.bins.code')), 'BAC-7');
    await user.click(screen.getByRole('button', { name: t('stock.bins.create') }));
    expect(await screen.findByText(t('stock.bins.emptyBin'))).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: t('stock.bins.fill') }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText(t('stock.refill.qty')), '3,5');
    await user.click(dialog.getByRole('button', { name: t('stock.refill.confirm') }));
    expect(await screen.findByRole('meter', { name: 'Quantité restante' })).toBeInTheDocument();
    expect(screen.getByText('BAC-7')).toBeInTheDocument();
  });

  it('shows an unfilled bin as an empty BinCard aligned with the others', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'stock');
    await user.type(await screen.findByLabelText(t('stock.bins.code')), 'BAC-8');
    await user.click(screen.getByRole('button', { name: t('stock.bins.create') }));
    const card = (await screen.findByText(t('stock.bins.emptyBin'))).closest('article')!;
    expect(card).toHaveClass('kl-bin');
    expect(within(card).getByText('BAC-8')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: t('stock.bins.fill') })).toBeInTheDocument();
  });

  it('puts the primary « Nouveau produit » button at the right end of the filter row', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    renderApp(store, 'stock');
    const button = await screen.findByRole('button', { name: t('stock.new.open') });
    expect(button).toHaveClass('kl-btn--primary');
    const toolbar = screen.getByTestId('stock-toolbar');
    expect(toolbar).toHaveClass('kl-inline--between');
    expect(toolbar.lastElementChild).toBe(button);
    expect(within(toolbar).getByRole('searchbox')).toBeInTheDocument();
  });

  it('rejects a duplicate bin code', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    await kilo.createContainer({ code: 'BAC-1' });
    const user = userEvent.setup();
    renderApp(store, 'stock');
    await user.type(await screen.findByLabelText(t('stock.bins.code')), 'BAC-1');
    await user.click(screen.getByRole('button', { name: t('stock.bins.create') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('error.bin_code_taken'));
  });
});

describe('Stock settings, filters and new product (items 11 to 13)', () => {
  const OPEN = t('stock.settings.open', { product: 'Lentilles vertes 500 g' });

  it('opens the stock settings from a gear button and confirms with ActionFeedback', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'stock');
    await user.click(await screen.findByRole('button', { name: OPEN }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByLabelText(t('product.lowStock')), '30');
    await user.click(dialog.getByRole('button', { name: t('product.lowStock.confirm') }));
    expect(
      await screen.findByText(t('stock.settings.done', { product: 'Lentilles vertes 500 g' })),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('filters below the threshold and combines with the search', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    await seedDelivered(kilo);
    const manager = createKilo({ store, clock: CLOCK, actor: 'seed', role: 'manager' });
    const [p] = await kilo.queries.stockByProduct();
    await kilo.createProduct({
      name: 'Amandes',
      category: 'Vrac',
      kind: 'bulk',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
      defaultOrigin: null,
    });
    await manager.saveLowStockThreshold(p!.productId, 100_000);
    const user = userEvent.setup();
    renderApp(store, 'stock');
    expect(await screen.findByRole('cell', { name: 'Amandes' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('stock.filter.below') }));
    expect(screen.queryByRole('cell', { name: 'Amandes' })).toBeNull();
    expect(screen.getByRole('cell', { name: 'Lentilles vertes 500 g' })).toBeInTheDocument();
    await user.type(screen.getByLabelText(t('stock.search.placeholder')), 'zzz');
    expect(screen.getByText(t('stock.filter.none'))).toBeInTheDocument();
  });

  it('sorts by DLC: nearest first, products without a date last', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    await seedDelivered(kilo);
    await kilo.createProduct({
      name: 'Abricots',
      category: 'Fruits',
      kind: 'produce',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
      defaultOrigin: null,
    });
    const user = userEvent.setup();
    renderApp(store, 'stock');
    await screen.findByRole('cell', { name: 'Abricots' });
    const names = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell')[0]!.textContent);
    expect(names()).toEqual(['Abricots', 'Lentilles vertes 500 g']);
    await user.click(screen.getByRole('button', { name: t('stock.filter.dlc') }));
    expect(names()).toEqual(['Lentilles vertes 500 g', 'Abricots']);
  });

  it('creates a product from Stock and lists it at once', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    await seedDelivered(kilo);
    const user = userEvent.setup();
    renderApp(store, 'stock');
    await user.click(await screen.findByRole('button', { name: t('stock.new.open') }));
    const form = within(await screen.findByTestId('product-form'));
    await user.type(form.getByLabelText(t('receiving.product.name')), 'Noix de cajou');
    await user.click(form.getByLabelText(t('receiving.product.allergens.none')));
    await user.click(form.getByRole('button', { name: t('receiving.product.submit') }));
    expect(
      await screen.findByText(t('stock.new.done', { product: 'Noix de cajou' })),
    ).toBeInTheDocument();
    expect(await screen.findByRole('cell', { name: 'Noix de cajou' })).toBeInTheDocument();
    expect(
      [...(await kilo.state()).products.values()].some((x) => x.name === 'Noix de cajou'),
    ).toBe(true);
  });
});
