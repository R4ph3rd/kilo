import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { todayParis } from '../../lib/format';
import { seedDelivered } from '../../test/delivered';
import { createKilo } from '@kilo/db';
import type { RegisterRow } from '@kilo/db';
import { registerGroupKey, sortRegisterRows } from './RegisterScreen';
import { CLOCK, makeStore, renderApp, seedKilo } from '../../test/helpers';

const download = vi.hoisted(() => vi.fn());
vi.mock('../../lib/download', () => ({ downloadText: download }));

beforeEach(() => download.mockClear());

const lotOf = (lots: { lotId: string; lotNumber: string }[], n: string) =>
  lots.find((l) => l.lotNumber === n)!.lotId;

/** A sale line allocated to a lot, as the POS will write it. */
async function sell(
  store: ReturnType<typeof makeStore>,
  productId: string,
  lotId: string,
  qty: number,
) {
  await store.append({
    type: 'sale.completed',
    actor: 'u',
    payload: {
      sale: {
        id: 'sale1',
        at: `${todayParis()}T10:00:00.000Z`,
        totalMicros: 0 as never,
        payments: [],
        lines: [
          {
            id: 'sl1',
            productId,
            unit: 'piece',
            quantity: qty as never,
            unitPriceMicros: 0 as never,
            priceSnapshotId: 's',
            vatBps: 550 as never,
            totalMicros: 0 as never,
            allocations: [{ lotId, quantity: qty as never }],
          },
        ],
      },
    },
  });
  await store.append({
    type: 'stock.moved',
    actor: 'u',
    payload: { lotId, productId, quantity: -qty as never, reason: 'sale', refId: 'sale1' },
  });
}

describe('Register screen', () => {
  it('is empty before any reception', async () => {
    renderApp(makeStore(), 'register');
    expect(
      await screen.findByRole('heading', { name: t('empty.register.title') }),
    ).toBeInTheDocument();
  });

  it('lists lots and filters by lot number, product and dates', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'register');
    expect(await screen.findByRole('cell', { name: 'LOT1' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'LOT2' })).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox'), 'lot2');
    await waitFor(() => expect(screen.queryByRole('cell', { name: 'LOT1' })).toBeNull());
    expect(screen.getByRole('cell', { name: 'LOT2' })).toBeInTheDocument();

    await user.clear(screen.getByRole('searchbox'));
    await user.selectOptions(
      screen.getByLabelText(t('register.filter.product')),
      'Lentilles vertes 500 g',
    );
    expect(await screen.findByRole('cell', { name: 'LOT1' })).toBeInTheDocument();

    await user.type(screen.getByLabelText(t('register.filter.from')), '2026-02-01');
    expect(
      await screen.findByRole('heading', { name: t('empty.register.title') }),
    ).toBeInTheDocument();
  });

  it('exports the filtered CSV under a dated filename', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'register');
    await screen.findByRole('cell', { name: 'LOT1' });
    await user.type(screen.getByRole('searchbox'), 'LOT1');
    await waitFor(() => expect(screen.queryByRole('cell', { name: 'LOT2' })).toBeNull());
    await user.click(screen.getByRole('button', { name: t('register.export') }));
    await waitFor(() => expect(download).toHaveBeenCalled());
    const [name, csv] = download.mock.calls[0] as [string, string];
    expect(name).toBe(`registre-${todayParis()}.csv`);
    expect(csv.startsWith('﻿Date de réception;Fournisseur;')).toBe(true);
    expect(csv).toContain(
      '05/01/2026;Terres du Sud;BL-S;Lentilles vertes 500 g;LOT1;non;DLC;18/08/2027;FR;12,000;pièce',
    );
    expect(csv).not.toContain('LOT2');
  });

  it('prints a print-only view', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderApp(store, 'register');
    await screen.findByRole('cell', { name: 'LOT1' });
    await user.click(screen.getByRole('button', { name: t('register.print') }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    // Back to the screen once the print dialog returns.
    expect(await screen.findByRole('button', { name: t('register.print') })).toBeInTheDocument();
    print.mockRestore();
  });

  it('opens the downward trace of a lot with remaining stock and bins', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const cat = await seedDelivered(kilo);
    const lots = await kilo.queries.register({});
    await kilo.recordLoss({ lotId: lotOf(lots, 'LOT1'), qty: 2_000, reason: 'Casse' });
    await sell(store, cat.packaged.id, lotOf(lots, 'LOT1'), 3_000);
    const user = userEvent.setup();
    renderApp(store, 'register');
    await user.click(await screen.findByRole('cell', { name: 'LOT1' }));
    const panel = within(await screen.findByTestId('lot-trace'));
    expect(panel.getByText('Lot LOT1')).toBeInTheDocument();
    expect(panel.getByText(t('register.trace.reception'))).toBeInTheDocument();
    expect(
      panel.getByText(t('register.trace.lossReason', { reason: 'Casse' })),
    ).toBeInTheDocument();
    expect(panel.getByText(t('register.trace.remaining')).parentElement).toHaveTextContent(
      '7 pièces',
    );
    expect(panel.getByText(t('register.trace.noBins'))).toBeInTheDocument();
    expect(cat.packaged.name).toBe('Lentilles vertes 500 g');
    await user.click(panel.getByRole('button', { name: t('register.trace.close') }));
    await waitFor(() => expect(screen.queryByTestId('lot-trace')).toBeNull());
  });

  it('names the bins that hold the lot', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    await seedDelivered(kilo);
    const lots = await kilo.queries.register({});
    const bin = await kilo.createContainer({ code: 'BIN1' });
    await createKilo({ store, clock: CLOCK, actor: 'recv', role: 'receiver' }).fillContainer({
      containerId: bin.id,
      lotId: lotOf(lots, 'LOT1'),
      qty: 5_000,
    });
    const user = userEvent.setup();
    renderApp(store, 'register');
    await user.click(await screen.findByRole('cell', { name: 'LOT1' }));
    const panel = within(await screen.findByTestId('lot-trace'));
    expect(panel.getByText(/Dans les bacs : BIN1/)).toBeInTheDocument();
    expect(panel.getByText(t('register.trace.fill', { code: 'BIN1' }))).toBeInTheDocument();
  });

  it('upward search returns the lots behind a product sold that day', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const cat = await seedDelivered(kilo);
    const lots = await kilo.queries.register({});
    await sell(store, cat.packaged.id, lotOf(lots, 'LOT2'), 2_000);
    const user = userEvent.setup();
    renderApp(store, 'register');
    await user.click(await screen.findByRole('button', { name: t('register.tab.upward') }));
    await user.click(screen.getByRole('button', { name: t('register.upward.search') }));
    const row = (await screen.findByRole('cell', { name: 'LOT2' })).closest('tr')!;
    expect(within(row).getByText('Terres du Sud')).toBeInTheDocument();
    expect(within(row).getByText('2 pièces')).toBeInTheDocument();
  });

  it('upward search says so when nothing was sold', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'register');
    await user.click(await screen.findByRole('button', { name: t('register.tab.upward') }));
    await user.click(screen.getByRole('button', { name: t('register.upward.search') }));
    expect(await screen.findByText(t('register.upward.none.title'))).toBeInTheDocument();
  });
});

const row = (over: Partial<RegisterRow>): RegisterRow => ({
  lotId: 'l',
  receivedAt: '2026-11-19T10:00:00.000Z',
  deliveryId: null,
  deliveryNoteNumber: null,
  supplierId: null,
  supplierName: 'Moulin',
  productId: 'p',
  productName: 'Lentilles',
  saleUnit: 'kg',
  lotNumber: 'A',
  internalLot: false,
  expiry: null,
  expiryKind: 'none',
  origin: null,
  quantity: 0,
  ...over,
});

describe('Register sorting and groups', () => {
  const rows = [
    row({ lotId: '1', receivedAt: '2026-11-19T10:00:00.000Z', lotNumber: 'B', quantity: 900 }),
    row({ lotId: '2', receivedAt: '2026-11-19T08:00:00.000Z', lotNumber: 'A', quantity: 10_000 }),
    row({ lotId: '3', receivedAt: '2026-11-18T09:00:00.000Z', lotNumber: 'C', quantity: 2_500 }),
  ];
  const ids = (r: RegisterRow[]) => r.map((x) => x.lotId).join('');

  it('sorts on underlying values: dates, amounts, text', () => {
    expect(ids(sortRegisterRows(rows, { key: 'date', dir: 'asc' }))).toBe('321');
    expect(ids(sortRegisterRows(rows, { key: 'qty', dir: 'asc' }))).toBe('132');
    expect(ids(sortRegisterRows(rows, { key: 'qty', dir: 'desc' }))).toBe('231');
    expect(ids(sortRegisterRows(rows, { key: 'lot', dir: 'asc' }))).toBe('213');
    expect(ids(sortRegisterRows(rows, null))).toBe('123');
  });

  it('groups rows of 19/11 and 18/11 apart in the default and date orders', () => {
    const keys = rows.map((r) => registerGroupKey(r, null));
    expect(keys).toEqual(['19/11/2026', '19/11/2026', '18/11/2026']);
    expect(new Set(keys).size).toBe(2);
    expect(registerGroupKey(rows[0]!, { key: 'lot', dir: 'asc' })).toBe('');
    expect(registerGroupKey(rows[0]!, { key: 'product', dir: 'asc' })).toBe('Lentilles');
  });

  it('cycles ascending, descending, default on date, text and amount headers', async () => {
    const store = makeStore();
    await seedDelivered(seedKilo(store), ['2027-09-01', '2027-08-18']);
    const user = userEvent.setup();
    renderApp(store, 'register');
    await screen.findByRole('cell', { name: 'LOT1' });
    const firstLot = () =>
      within(screen.getAllByRole('row')[1]!).getAllByRole('cell')[4]!.textContent;
    const header = (key: string) =>
      screen.getByRole('columnheader', { name: new RegExp(t(`register.col.${key}`)) });
    const defaultFirst = firstLot();
    for (const key of ['dlc', 'lot', 'qty']) {
      const th = header(key);
      await user.click(within(th).getByRole('button'));
      expect(header(key)).toHaveAttribute('aria-sort', 'ascending');
      if (key === 'dlc') expect(firstLot()).toBe('LOT2');
      if (key === 'lot') expect(firstLot()).toBe('LOT1');
      await user.click(within(header(key)).getByRole('button'));
      expect(header(key)).toHaveAttribute('aria-sort', 'descending');
      if (key === 'dlc') expect(firstLot()).toBe('LOT1');
      if (key === 'lot') expect(firstLot()).toBe('LOT2');
      await user.click(within(header(key)).getByRole('button'));
      expect(header(key)).toHaveAttribute('aria-sort', 'none');
      expect(firstLot()).toBe(defaultFirst);
    }
  });
});
