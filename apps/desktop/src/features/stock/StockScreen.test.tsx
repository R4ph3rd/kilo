import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { todayParis } from '../../lib/format';
import { seedDelivered } from '../../test/delivered';
import { makeStore, renderApp, seedKilo } from '../../test/helpers';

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
    await user.click(await screen.findByRole('button', { name: t('stock.loss.open') }));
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
    await user.click(await screen.findByRole('button', { name: t('stock.loss.open') }));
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
