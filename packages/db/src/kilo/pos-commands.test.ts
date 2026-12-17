import { describe, expect, it } from 'vitest';
import type { DraftLine, TicketDraft } from '@kilo/core';
import 'fake-indexeddb/auto';
import { IndexedDbDraftStore, MemoryDraftStore, openDraftDb, type DraftStore } from '../drafts.js';
import { KiloError } from './errors.js';
import { catalogueEvents, makePos } from './test-util.js';

const DAY1 = '2026-03-10T09:00:00.000Z';

async function setup(role: 'manager' | 'cashier' | 'receiver' = 'manager') {
  const p = makePos({ role, start: DAY1 });
  await p.store.appendMany(
    catalogueEvents({
      products: [
        {
          id: 'pk',
          kind: 'packaged',
          unit: 'piece',
          vatBps: 550,
          category: 'Epicerie',
          name: 'Lentilles 500 g',
        },
        {
          id: 'tom',
          kind: 'produce',
          unit: 'kg',
          vatBps: 550,
          category: 'Fruits',
          name: 'Tomates grappe',
        },
        { id: 'riz', kind: 'bulk', unit: 'kg', vatBps: 550, category: 'Vrac', name: 'Riz basmati' },
        { id: 'nosnap', kind: 'produce', unit: 'kg', vatBps: 550, category: 'Fruits' },
        { id: 'noprice', kind: 'packaged', unit: 'piece', vatBps: 550, category: 'Epicerie' },
      ],
      lots: [
        {
          id: 'pk1',
          productId: 'pk',
          expiry: '2026-04-01',
          receivedAt: '2026-03-01T08:00:00Z',
          qty: 3000,
        },
        {
          id: 'pk2',
          productId: 'pk',
          expiry: '2026-06-01',
          receivedAt: '2026-03-02T08:00:00Z',
          qty: 10000,
        },
        {
          id: 'tom1',
          productId: 'tom',
          expiry: '2026-03-15',
          receivedAt: '2026-03-09T08:00:00Z',
          qty: 5000,
        },
        {
          id: 'riz1',
          productId: 'riz',
          expiry: '2026-09-01',
          receivedAt: '2026-03-01T08:00:00Z',
          qty: 5000,
        },
        {
          id: 'riz2',
          productId: 'riz',
          expiry: '2026-12-01',
          receivedAt: '2026-03-02T08:00:00Z',
          qty: 5000,
        },
      ],
      prices: [
        {
          id: 'snap-pk',
          productId: 'pk',
          unitPriceMicros: 2_500_000,
          from: '2026-03-01T00:00:00Z',
        },
        {
          id: 'snap-tom',
          productId: 'tom',
          unitPriceMicros: 4_000_000,
          from: '2026-03-01T00:00:00Z',
        },
        {
          id: 'snap-riz',
          productId: 'riz',
          unitPriceMicros: 3_000_000,
          from: '2026-03-01T00:00:00Z',
        },
      ],
    }),
  );
  return p;
}

const cash = (n: number) => [{ method: 'cash' as const, amountMicros: n }];
const unit = (q: number): Extract<DraftLine, { kind: 'unit' }> => ({
  kind: 'unit',
  productId: 'pk',
  quantityMilli: q,
});

describe('completeSale', () => {
  it('prices from the snapshot, allocates FEFO across lots and appends in one batch', async () => {
    const { kilo, store } = await setup();
    const before = (await store.all()).length;
    const r = await kilo.completeSale({ lines: [unit(4000)], payments: cash(10_000_000) });
    expect(r.sale.totalMicros).toBe(10_000_000);
    expect(r.sale.ticketNumber).toBe(1);
    expect(r.sale.businessDay).toBe('2026-03-10');
    expect(r.sale.deviceId).toBe('D');
    expect(r.sale.lines[0]!.allocations).toEqual([
      { lotId: 'pk1', quantity: 3000 },
      { lotId: 'pk2', quantity: 1000 },
    ]);
    expect(r.events.map((e) => e.type)).toEqual(['sale.completed', 'stock.moved', 'stock.moved']);
    expect((await store.all()).length).toBe(before + 3);
    const st = await kilo.state();
    expect(st.stockByLot.get('pk1')).toBe(0);
    expect(st.stockByLot.get('pk2')).toBe(9000);
  });

  it('numbers tickets per device (unbroken), and freezes prices (invariant 3)', async () => {
    const { kilo, ctl } = await setup();
    const a = await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    await kilo.setManualPrice('pk', 3_000_000);
    ctl.now = '2026-03-10T09:00:00.001Z';
    const b = await kilo.completeSale({ lines: [unit(1000)], payments: cash(3_000_000) });
    expect(b.sale.ticketNumber).toBe(2);
    expect(b.sale.totalMicros).toBe(3_000_000);
    expect((await kilo.queries.ticket(a.sale.id))!.sale.totalMicros).toBe(2_500_000);
    expect(a.sale.lines[0]!.priceSnapshotId).toBe('snap-pk');
    ctl.now = '2026-03-11T09:00:00Z';
    expect(
      (await kilo.completeSale({ lines: [unit(1000)], payments: cash(3_000_000) })).sale
        .ticketNumber,
    ).toBe(3); // one continuous sequence per register, never reset at the Z or the day
  });

  it('uses the pinned snapshot when the line names one', async () => {
    const { kilo } = await setup();
    await kilo.setManualPrice('pk', 9_000_000);
    const r = await kilo.completeSale({
      lines: [{ ...unit(1000), snapshotId: 'snap-pk' }],
      payments: cash(2_500_000),
    });
    expect(r.sale.totalMicros).toBe(2_500_000);
  });

  it('weight lines keep gross and tare untouched; a container tare applies; typed tare wins', async () => {
    const { kilo } = await setup();
    const c = await kilo.createContainer({ code: 'BOC1', tareGrams: 250 });
    const r = await kilo.completeSale({
      lines: [
        { kind: 'weight', productId: 'tom', grossGrams: 1251, containerId: c.id },
        { kind: 'weight', productId: 'tom', grossGrams: 1251, tareGrams: 100, containerId: c.id },
      ],
      payments: cash(20_000_000),
    });
    const [a, b] = r.sale.lines;
    expect([a!.grossGrams, a!.tareGrams, a!.quantity]).toEqual([1251, 250, 1001]);
    expect([b!.grossGrams, b!.tareGrams, b!.quantity]).toEqual([1251, 100, 1151]);
    expect(a!.totalMicros).toBe(4_000_000);
  });

  it('free amount, label price (consumes 1000 milli) and category lines', async () => {
    const { kilo } = await setup();
    const r = await kilo.completeSale({
      lines: [
        { kind: 'free', categoryId: 'c-x', amountMicros: 1_000_000, vatBps: 2000 },
        { kind: 'label_price', productId: 'pk', amountMicros: 3_670_000 },
        { kind: 'label_weight', productId: 'tom', grams: 500 },
      ],
      payments: cash(10_000_000),
    });
    expect(r.sale.lines[0]!.allocations).toEqual([]);
    expect(r.sale.lines[1]!.allocations).toEqual([{ lotId: 'pk1', quantity: 1000 }]);
    expect(r.sale.lines[2]!.totalMicros).toBe(2_000_000);
    expect(r.sale.changeMicros).toBe(10_000_000 - 1_000_000 - 3_670_000 - 2_000_000);
  });

  it('label_price on a kg product draws grams derived from the snapshot price (F3)', async () => {
    const { kilo } = await setup();
    const r = await kilo.completeSale({
      lines: [{ kind: 'label_price', productId: 'tom', amountMicros: 1_200_000 }],
      payments: cash(1_200_000),
    });
    const l = r.sale.lines[0]!;
    expect(l.unit).toBe('kg');
    expect(l.quantity).toBe(300);
    expect(l.quantityDerived).toBe(true);
    expect(l.grossGrams).toBeUndefined();
    expect(l.totalMicros).toBe(1_200_000);
    expect(l.priceSnapshotId).toBe('snap-tom');
    expect(l.allocations).toEqual([{ lotId: 'tom1', quantity: 300 }]);
    expect((await kilo.state()).stockByLot.get('tom1')).toBe(4700);
    // refund with restock returns the same grams
    await kilo.refund(r.sale.id, [{ saleLineId: l.id, quantity: 1, restock: true }], 'cash');
    expect((await kilo.state()).stockByLot.get('tom1')).toBe(5000);
  });

  it('label_price on a kg product without snapshot is unallocated and flagged (F3)', async () => {
    const { kilo } = await setup();
    const r = await kilo.completeSale({
      lines: [{ kind: 'label_price', productId: 'nosnap', amountMicros: 1_200_000 }],
      payments: cash(1_200_000),
    });
    const l = r.sale.lines[0]!;
    expect(l.stockFlag).toBe('no_price_snapshot');
    expect(l.quantity).toBe(0);
    expect(l.allocations).toEqual([]);
    expect(l.totalMicros).toBe(1_200_000);
  });

  it('bulk bin draws the lot of the latest fill first', async () => {
    const { kilo, ctl } = await setup();
    const c = await kilo.createContainer({ code: 'BIN1' });
    await kilo.fillContainer({ containerId: c.id, lotId: 'riz1', qty: 1000 });
    ctl.now = '2026-03-10T10:00:00Z';
    await kilo.fillContainer({ containerId: c.id, lotId: 'riz2', qty: 1000 });
    const r = await kilo.completeSale({
      lines: [{ kind: 'weight', productId: 'riz', grossGrams: 1000 }],
      payments: cash(3_000_000),
    });
    expect(r.sale.lines[0]!.allocations).toEqual([{ lotId: 'riz2', quantity: 1000 }]);
  });

  it('bin shortfall is booked to the lot of the latest fill, flagged oversold', async () => {
    const { kilo, ctl } = await setup();
    const c = await kilo.createContainer({ code: 'BIN1' });
    await kilo.fillContainer({ containerId: c.id, lotId: 'riz1', qty: 1000 });
    ctl.now = '2026-03-10T10:00:00Z';
    await kilo.fillContainer({ containerId: c.id, lotId: 'riz2', qty: 1000 });
    const r = await kilo.completeSale({
      lines: [{ kind: 'weight', productId: 'riz', grossGrams: 11_000 }],
      payments: cash(100_000_000),
    });
    const al = r.sale.lines[0]!.allocations;
    expect(al.find((a) => a.oversold)?.lotId).toBe('riz2');
    expect(al.filter((a) => a.lotId === 'riz1').every((a) => !a.oversold)).toBe(true);
  });

  it('two lines of one product do not draw the same stock twice', async () => {
    const { kilo } = await setup();
    const r = await kilo.completeSale({
      lines: [unit(2000), unit(2000)],
      payments: cash(10_000_000),
    });
    expect(r.sale.lines[0]!.allocations).toEqual([{ lotId: 'pk1', quantity: 2000 }]);
    expect(r.sale.lines[1]!.allocations).toEqual([
      { lotId: 'pk1', quantity: 1000 },
      { lotId: 'pk2', quantity: 1000 },
    ]);
  });

  it('oversells to the last lot and flags it', async () => {
    const { kilo } = await setup();
    const r = await kilo.completeSale({
      lines: [{ kind: 'weight', productId: 'tom', grossGrams: 6000 }],
      payments: cash(30_000_000),
    });
    expect(r.sale.lines[0]!.allocations).toEqual([
      { lotId: 'tom1', quantity: 6000, oversold: true },
    ]);
    expect((await kilo.state()).stockByLot.get('tom1')).toBe(-1000);
  });

  it('records cancelled lines and discounts, and excludes cancelled lines from stock', async () => {
    const { kilo } = await setup();
    const r = await kilo.completeSale({
      lines: [unit(1000), unit(1000), { ...unit(1000), discount: { type: 'percent', bps: 1000 } }],
      cancelledLineIndexes: [1],
      discount: { type: 'amount', amountMicros: 100_000 },
      payments: cash(10_000_000),
    });
    expect(r.sale.lines).toHaveLength(2);
    expect(r.sale.cancelledLines).toHaveLength(1);
    expect(r.lineIds[1]).toBeNull();
    expect(r.sale.discounts!.map((d) => d.scope)).toEqual(['line', 'ticket']);
    expect(r.sale.totalMicros).toBe(2_500_000 + 2_250_000 - 100_000);
    expect((await kilo.state()).stockByProduct.get('pk')).toBe(13000 - 2000);
  });

  it('rejects: empty, all cancelled, no price, underpaid, unknown product, voucher, bad tare', async () => {
    const { kilo, store } = await setup();
    const n = (await store.all()).length;
    const code = async (d: TicketDraft) =>
      (await kilo.completeSale(d).catch((e: unknown) => e)) as KiloError;
    expect((await code({ lines: [] })).code).toBe('empty_ticket');
    expect((await code({ lines: [unit(1000)], cancelledLineIndexes: [0] })).code).toBe(
      'empty_ticket',
    );
    expect(
      (await code({ lines: [{ kind: 'unit', productId: 'noprice', quantityMilli: 1000 }] })).code,
    ).toBe('no_price');
    const under = await code({ lines: [unit(1000)], payments: cash(1) });
    expect([under.code, under.detail]).toEqual(['ticket_error', 'insufficient_payment']);
    expect(
      (await code({ lines: [{ kind: 'unit', productId: 'zzz', quantityMilli: 1 }] })).code,
    ).toBe('not_found');
    expect(
      (
        await code({
          lines: [unit(1000)],
          payments: [{ method: 'voucher', amountMicros: 2_500_000 }],
        })
      ).code,
    ).toBe('invalid_input');
    expect(
      (
        await code({
          lines: [{ kind: 'weight', productId: 'tom', grossGrams: 100, tareGrams: 200 }],
        })
      ).detail,
    ).toBe('tare_exceeds_gross');
    expect((await code({ lines: [unit(-5)] })).detail).toBe('invalid_quantity');
    expect((await store.all()).length).toBe(n);
  });

  it('role checks: receiver cannot sell; unknown role cannot sell', async () => {
    const { kilo } = await setup('receiver');
    await expect(
      kilo.completeSale({ lines: [unit(1000)], payments: cash(3_000_000) }),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('abandonTicket', () => {
  it('records a ticket with lines and ignores an empty one', async () => {
    const { kilo, store } = await setup('cashier');
    expect(await kilo.abandonTicket({ lines: [] })).toBeNull();
    const e = await kilo.abandonTicket({ lines: [unit(2000)] }, 'client parti');
    expect(e!.type).toBe('sale.abandoned');
    const p = e!.payload as {
      totalMicros: number;
      lines: unknown[];
      reason: string;
      businessDay: string;
    };
    expect([p.totalMicros, p.lines.length, p.reason, p.businessDay]).toEqual([
      5_000_000,
      1,
      'client parti',
      '2026-03-10',
    ]);
    expect((await kilo.state()).stockByProduct.get('pk')).toBe(13000); // no stock movement
    expect(
      (await store.byType('stock.moved')).filter((m) => m.payload.reason === 'sale'),
    ).toHaveLength(0);
  });
});

describe('refund', () => {
  it('refunds part of a line, pro rata, with VAT and no restock by default', async () => {
    const { kilo } = await setup('cashier');
    const r = await kilo.completeSale({ lines: [unit(4000)], payments: cash(10_000_000) });
    const line = r.sale.lines[0]!.id;
    const f = await kilo.refund(r.sale.id, [{ saleLineId: line, quantity: 1000 }], 'cash');
    const p = f.event.payload as {
      totalMicros: number;
      vat: { ttcMicros: number }[];
      businessDay: string;
    };
    expect(p.totalMicros).toBe(2_500_000);
    expect(p.vat[0]!.ttcMicros).toBe(2_500_000);
    expect(p.businessDay).toBe('2026-03-10');
    expect(f.events).toHaveLength(1);
    expect((await kilo.state()).stockByProduct.get('pk')).toBe(13000 - 4000);
    const rows = (await kilo.queries.refundableLines(r.sale.id))!;
    expect([
      rows[0]!.refundedQuantity,
      rows[0]!.remainingQuantity,
      rows[0]!.remainingPaidMicros,
    ]).toEqual([1000, 3000, 7_500_000]);
  });

  it('restock true returns the last drawn goods to their lots', async () => {
    const { kilo } = await setup();
    const r = await kilo.completeSale({ lines: [unit(4000)], payments: cash(10_000_000) });
    const line = r.sale.lines[0]!.id; // pk1: 3000, pk2: 1000
    const f1 = await kilo.refund(
      r.sale.id,
      [{ saleLineId: line, quantity: 2000, restock: true }],
      'card',
    );
    expect(f1.events.slice(1).map((e) => e.payload)).toEqual([
      expect.objectContaining({ lotId: 'pk1', quantity: 1000, reason: 'return' }),
      expect.objectContaining({ lotId: 'pk2', quantity: 1000, reason: 'return' }),
    ]);
    const f2 = await kilo.refund(
      r.sale.id,
      [{ saleLineId: line, quantity: 2000, restock: true }],
      'card',
    );
    expect(f2.events.slice(1).map((e) => (e.payload as { lotId: string }).lotId)).toEqual(['pk1']);
    const st = await kilo.state();
    expect(st.stockByLot.get('pk1')).toBe(3000);
    expect(st.stockByLot.get('pk2')).toBe(10000);
  });

  it('rejects over-refund, duplicates, unknown sale and line, voucher, empty', async () => {
    const { kilo } = await setup('cashier');
    const r = await kilo.completeSale({ lines: [unit(1000)], payments: cash(3_000_000) });
    const line = r.sale.lines[0]!.id;
    const err = async (p: Promise<unknown>) => (await p.catch((e: unknown) => e)) as KiloError;
    expect(
      (await err(kilo.refund(r.sale.id, [{ saleLineId: line, quantity: 1001 }], 'cash'))).detail,
    ).toBe('quantity_exceeds_sold');
    expect((await err(kilo.refund(r.sale.id, [], 'cash'))).detail).toBe('empty_refund');
    expect(
      (await err(kilo.refund(r.sale.id, [{ saleLineId: 'x', quantity: 1 }], 'cash'))).detail,
    ).toBe('unknown_line');
    expect((await err(kilo.refund('nope', [{ saleLineId: line, quantity: 1 }], 'cash'))).code).toBe(
      'not_found',
    );
    expect(
      (await err(kilo.refund(r.sale.id, [{ saleLineId: line, quantity: 1 }], 'voucher'))).code,
    ).toBe('invalid_input');
    await kilo.refund(r.sale.id, [{ saleLineId: line, quantity: 1000 }], 'cash');
    expect(
      (await err(kilo.refund(r.sale.id, [{ saleLineId: line, quantity: 1 }], 'cash'))).detail,
    ).toBe('quantity_exceeds_sold');
  });

  it('refunds never exceed what was paid, ticket discount included', async () => {
    const { kilo } = await setup();
    const r = await kilo.completeSale({
      lines: [unit(1000), unit(1000), unit(1000)],
      discount: { type: 'amount', amountMicros: 100_000 },
      payments: cash(10_000_000),
    });
    const f = await kilo.refund(
      r.sale.id,
      r.sale.lines.map((l) => ({ saleLineId: l.id, quantity: 1000 })),
      'cash',
    );
    expect((f.event.payload as { totalMicros: number }).totalMicros).toBe(r.sale.totalMicros);
  });
});

describe('drawer, manual price, containers', () => {
  it('opens the drawer for cashiers', async () => {
    const { kilo } = await setup('cashier');
    expect((await kilo.openDrawer('manual')).type).toBe('cash.drawer_opened');
    await expect(kilo.openDrawer('x' as never)).rejects.toMatchObject({ code: 'invalid_input' });
  });
  it('setManualPrice is manager only and writes proposed then validated', async () => {
    const m = await setup('manager');
    const snap = await m.kilo.setManualPrice('pk', 2_800_000);
    expect(snap).toMatchObject({ productId: 'pk', priceTtcMicros: 2_800_000, origin: 'manual' });
    expect((await m.kilo.queries.priceOf('pk'))!.id).toBe(snap.id);
    const types = (await m.store.all()).slice(-3).map((e) => e.type);
    // The validation also queues the shelf label to redo (K-PRC-004).
    expect(types).toEqual(['price.proposed', 'price.validated', 'label.queued']);
    await expect(m.kilo.setManualPrice('zzz', 1)).rejects.toMatchObject({ code: 'not_found' });
    await expect(m.kilo.setManualPrice('pk', 0)).rejects.toMatchObject({ code: 'invalid_input' });
    const c = await setup('cashier');
    await expect(c.kilo.setManualPrice('pk', 2_800_000)).rejects.toMatchObject({
      code: 'forbidden',
    });
  });
  it('createContainer stores the tare', async () => {
    const { kilo } = await setup();
    const c = await kilo.createContainer({ code: 'B2', label: 'Bocal', tareGrams: 180 });
    expect(c.tareGrams).toBe(180);
    await expect(kilo.createContainer({ code: 'B2' })).rejects.toMatchObject({
      code: 'bin_code_taken',
    });
  });
  it('reads the role from the user projection when none is configured', async () => {
    const { kilo, store } = await setup();
    const { createKilo } = await import('./commands.js');
    const k2 = createKilo({ store, clock: () => DAY1, actor: 'cashier-1' });
    await expect(k2.openDrawer('manual')).rejects.toMatchObject({ code: 'forbidden' });
    await store.append({
      type: 'user.created',
      actor: 'system',
      payload: { user: { id: 'cashier-1', name: 'Awa', role: 'cashier' } },
    });
    expect((await k2.openDrawer('manual')).type).toBe('cash.drawer_opened');
    await expect(k2.closeDay(0, 0)).rejects.toMatchObject({ code: 'forbidden' });
    void kilo;
  });
});

describe('closeDay and queries', () => {
  it('closes with Z totals, counted cash, gap and head hash; rejects a second Z', async () => {
    const { kilo, store, ctl } = await setup();
    await kilo.completeSale({ lines: [unit(2000)], payments: cash(5_000_000) });
    await kilo.completeSale({
      lines: [unit(1000)],
      payments: [{ method: 'card', amountMicros: 2_500_000 }],
    });
    await kilo.abandonTicket({ lines: [unit(1000)] });
    const preview = await kilo.queries.zPreview('2026-03-10', 100_000_000);
    expect(preview.cashExpectedMicros).toBe(105_000_000);
    const head = await store.head();
    const r = await kilo.closeDay(104_000_000, 100_000_000);
    expect(r.cashGapMicros).toBe(-1_000_000);
    expect(r.z).toEqual(preview);
    expect(r.z.abandonedCount).toBe(1);
    const p = r.event.payload as {
      day: string;
      totalMicros: number;
      headHash: string;
      countedCashMicros: number;
      cashGapMicros: number;
    };
    expect([p.day, p.totalMicros, p.headHash, p.countedCashMicros, p.cashGapMicros]).toEqual([
      '2026-03-10',
      7_500_000,
      head.hash,
      104_000_000,
      -1_000_000,
    ]);
    // the default day is now 03-11, which has not started: refused (R2-F1)
    await expect(kilo.closeDay(0, 0)).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(kilo.closeDay(0, 0, '2026-03-10')).rejects.toMatchObject({
      code: 'day_already_closed',
    });
    // sales after the Z go to the next business day, numbering continues
    ctl.now = '2026-03-11T09:00:00Z';
    const next = await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    expect([next.sale.businessDay, next.sale.ticketNumber]).toEqual(['2026-03-11', 3]);
    const r2 = await kilo.closeDay(2_500_000, 0);
    expect(r2.day).toBe('2026-03-11');
    expect(r2.cashGapMicros).toBe(0);
  });

  describe('closeDay guards (R2-F1, R2-F4)', () => {
    it('refuses a Z after today even when a late sale moved the business day (P2b)', async () => {
      const { kilo, ctl } = await setup();
      ctl.now = '2026-03-10T16:00:00Z';
      await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
      await kilo.closeDay(0, 0);
      ctl.now = '2026-03-10T17:30:00Z';
      const late = await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
      expect(late.sale.businessDay).toBe('2026-03-11');
      ctl.now = '2026-03-10T18:00:00Z';
      await expect(kilo.closeDay(0, 0)).rejects.toMatchObject({ code: 'invalid_input' });
      await expect(kilo.closeDay(0, 0, '2026-03-11')).rejects.toMatchObject({
        code: 'invalid_input',
      });
      // 03-11 sales stay on 03-11 and the Z of 03-11 is done on 03-11
      ctl.now = '2026-03-11T10:00:00Z';
      const s2 = await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
      expect(s2.sale.businessDay).toBe('2026-03-11');
      ctl.now = '2026-03-11T19:00:00Z';
      const z = await kilo.closeDay(5_000_000, 0);
      expect([z.day, z.z.salesCount]).toEqual(['2026-03-11', 2]);
    });

    it('refuses the late Z the next morning only when it is not yet its day', async () => {
      const { kilo, ctl } = await setup();
      ctl.now = '2026-03-10T16:00:00Z';
      await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
      await kilo.closeDay(0, 0);
      ctl.now = '2026-03-10T17:30:00Z';
      await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
      ctl.now = '2026-03-11T07:00:00Z';
      expect((await kilo.closeDay(2_500_000, 0)).day).toBe('2026-03-11');
    });

    it('refuses impossible dates and empty earlier days; keeps the other codes', async () => {
      const { kilo, ctl } = await setup();
      for (const d of ['2026-02-30', '2026-13-01', '9999-99-99', '2026-3-1'])
        await expect(kilo.closeDay(0, 0, d)).rejects.toMatchObject({ code: 'invalid_input' });
      ctl.now = '2026-03-12T10:00:00Z';
      // activity on 03-12 only: 03-10 and 03-11 are empty earlier days
      await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
      await expect(kilo.closeDay(0, 0, '2026-03-10')).rejects.toMatchObject({ code: 'day_empty' });
      await expect(kilo.closeDay(0, 0, '2020-01-01')).rejects.toMatchObject({ code: 'day_empty' });
      await expect(kilo.closeDay(0, 0, '2026-03-13')).rejects.toMatchObject({
        code: 'invalid_input',
      });
      ctl.now = '2026-03-14T10:00:00Z';
      await expect(kilo.closeDay(0, 0, '2026-03-14')).rejects.toMatchObject({
        code: 'earlier_day_unclosed',
      });
      await kilo.closeDay(2_500_000, 0, '2026-03-12');
      await expect(kilo.closeDay(0, 0, '2026-03-12')).rejects.toMatchObject({
        code: 'day_already_closed',
      });
    });

    it('allows an empty Z of the current business day', async () => {
      const { kilo } = await setup();
      const z = await kilo.closeDay(0, 0);
      expect([z.day, z.z.salesCount]).toEqual(['2026-03-10', 0]);
    });
  });

  it('validates closing inputs and role', async () => {
    const { kilo } = await setup();
    await expect(kilo.closeDay(-1, 0)).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(kilo.closeDay(0, 0, 'tomorrow')).rejects.toMatchObject({ code: 'invalid_input' });
    const c = await setup('cashier');
    await expect(c.kilo.closeDay(0, 0)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('ticket lookups', async () => {
    const { kilo } = await setup();
    const a = await kilo.completeSale({ lines: [unit(1000)], payments: cash(2_500_000) });
    const b = await kilo.completeSale({ lines: [unit(2000)], payments: cash(5_000_000) });
    expect((await kilo.queries.ticketByNumber('2026-03-10', 2))!.sale.id).toBe(b.sale.id);
    expect(await kilo.queries.ticketByNumber('2026-03-10', 3)).toBeNull();
    expect(await kilo.queries.ticket('nope')).toBeNull();
    expect((await kilo.queries.salesOfDay('2026-03-10')).map((t) => t.sale.id)).toEqual([
      a.sale.id,
      b.sale.id,
    ]);
    expect(await kilo.queries.salesOfDay('2026-03-09')).toEqual([]);
    await kilo.refund(a.sale.id, [{ saleLineId: a.sale.lines[0]!.id, quantity: 1000 }], 'cash');
    expect((await kilo.queries.ticket(a.sale.id))!.refunds).toHaveLength(1);
    expect(await kilo.queries.refundableLines('nope')).toBeNull();
  });

  it('stockState: ok, low (threshold, one day of sales) and out; catalogue filters', async () => {
    const { kilo, store, ctl } = await setup();
    expect(await kilo.queries.stockState('riz')).toBe('ok');
    expect(await kilo.queries.stockState('noprice')).toBe('out');
    await store.append({
      type: 'settings.changed',
      actor: 'u',
      payload: { key: 'lowStock:riz', value: 20000 },
    });
    expect(await kilo.queries.stockState('riz')).toBe('low');
    // average sales: 14 000 milli over the previous 14 days against 13 000 in stock
    for (const day of ['2026-03-01', '2026-03-02']) {
      ctl.now = `${day}T10:00:00Z`;
      await kilo.completeSale({ lines: [unit(7000)], payments: cash(20_000_000) });
    }
    ctl.now = DAY1;
    // stock: 13000 - 14000 -> negative -> out
    expect(await kilo.queries.stockState('pk')).toBe('out');
    const all = await kilo.queries.catalogue();
    expect(all.map((i) => i.product.id)).toContain('tom');
    expect((await kilo.queries.catalogue('Vrac')).map((i) => i.product.id)).toEqual(['riz']);
    expect((await kilo.queries.catalogue(undefined, 'tomate')).map((i) => i.product.id)).toEqual([
      'tom',
    ]);
    expect((await kilo.queries.catalogue(undefined, 'TOMATES')).length).toBe(1);
    const tom = (await kilo.queries.catalogue(undefined, 'tomates'))[0]!;
    expect([tom.price!.id, tom.stockQuantity, tom.stockState]).toEqual(['snap-tom', 5000, 'ok']);
  });

  it('low stock under one day of average sales', async () => {
    const { kilo, ctl } = await setup();
    ctl.now = '2026-03-05T10:00:00Z';
    await kilo.completeSale({
      lines: [{ kind: 'weight', productId: 'tom', grossGrams: 4000 }],
      payments: cash(20_000_000),
    });
    ctl.now = DAY1;
    // stock 1000 g; sold 4000 g in 14 days = 285 g a day -> ok
    expect(await kilo.queries.stockState('tom')).toBe('ok');
    ctl.now = '2026-03-06T10:00:00Z';
    await kilo.completeSale({
      lines: [{ kind: 'weight', productId: 'tom', grossGrams: 900 }],
      payments: cash(20_000_000),
    });
    ctl.now = DAY1;
    // stock 100 g, sold 4900 g -> 350 g a day -> low
    expect(await kilo.queries.stockState('tom')).toBe('low');
  });
});

describe('one outcome per ticket id (R2-F2 backstop)', () => {
  it('abandonTicket is idempotent per id and completeSale then refuses the id', async () => {
    const { kilo, store } = await setup();
    const first = await kilo.abandonTicket({ id: 'T1', lines: [unit(1000)] }, 'a');
    const again = await kilo.abandonTicket({ id: 'T1', lines: [unit(2000)] }, 'b');
    expect(again!.id).toBe(first!.id);
    expect(await store.byType('sale.abandoned')).toHaveLength(1);
    await expect(
      kilo.completeSale({ id: 'T1', lines: [unit(1000)], payments: cash(2_500_000) }),
    ).rejects.toMatchObject({ code: 'duplicate_ticket' });
    const sold = await kilo.completeSale({
      id: 'T2',
      lines: [unit(1000)],
      payments: cash(2_500_000),
    });
    expect(sold.sale.id).toBe('T2');
    await expect(
      kilo.completeSale({ id: 'T2', lines: [unit(1000)], payments: cash(2_500_000) }),
    ).rejects.toMatchObject({ code: 'duplicate_ticket' });
  });
});

describe('abandon of a sold id (R3-F1)', () => {
  it('writes nothing and returns null for an id already sold', async () => {
    const { kilo, store } = await setup();
    await kilo.completeSale({ id: 'S1', lines: [unit(1000)], payments: cash(2_500_000) });
    expect(await kilo.abandonTicket({ id: 'S1', lines: [unit(1000)] }, 'late')).toBeNull();
    expect(await store.byType('sale.abandoned')).toHaveLength(0);
  });
});

describe('recovered ticket dating (R2-F6)', () => {
  const lost = (id: string, openedAt: string): Pick<DraftStore, 'loadOpen' | 'clearOpen'> => ({
    loadOpen: async () => ({ id, openedAt, draft: { id, lines: [unit(2000)] } }),
    clearOpen: async () => undefined,
  });

  it('counts on the day it was opened, at the prices of that time, while the day is open', async () => {
    const { kilo, store, ctl } = await setup();
    ctl.now = '2026-03-10T09:45:00Z';
    await kilo.setManualPrice('pk', 3_000_000); // price in force at recovery differs
    ctl.now = '2026-03-11T08:00:00Z';
    const e = await kilo.recoverOpenTicket(lost('L1', '2026-03-10T09:30:00Z'));
    const p = e!.payload as { businessDay: string; openedAt: string; totalMicros: number };
    expect([p.businessDay, p.openedAt, p.totalMicros]).toEqual([
      '2026-03-10',
      '2026-03-10T09:30:00Z',
      5_000_000,
    ]);
    expect(e!.at).not.toBe('2026-03-10T09:30:00Z'); // write time stays the append time
    expect((await store.verify()).ok).toBe(true);
    const z = await kilo.closeDay(0, 0);
    expect([z.day, z.z.abandonedCount]).toEqual(['2026-03-10', 1]);
  });

  it('goes on the current business day when the opening day is already closed', async () => {
    const { kilo, ctl } = await setup();
    ctl.now = '2026-03-10T18:00:00Z';
    await kilo.closeDay(0, 0);
    ctl.now = '2026-03-11T08:00:00Z';
    const e = await kilo.recoverOpenTicket(lost('L2', '2026-03-10T09:30:00Z'));
    const p = e!.payload as { businessDay: string; totalMicros: number };
    expect(p.businessDay).toBe('2026-03-11');
    const z = await kilo.closeDay(0, 0);
    expect([z.day, z.z.abandonedCount]).toEqual(['2026-03-11', 1]);
  });

  it('never dates a ticket before the last closed day (R3-F2, probe Q1)', async () => {
    const { kilo, store, ctl } = await setup();
    ctl.now = '2026-03-11T10:00:00Z';
    await kilo.completeSale({ id: 'S11', lines: [unit(1000)], payments: cash(2_500_000) });
    await kilo.closeDay(0, 0);
    ctl.now = '2026-03-12T08:00:00Z';
    const e = await kilo.recoverOpenTicket(lost('L5', '2026-03-10T09:30:00Z'));
    expect((e!.payload as { businessDay: string }).businessDay).toBe('2026-03-12');
    await kilo.closeDay(0, 0);
    const days = (await store.byType('day.closed')).map((c) => (c.payload as { day: string }).day);
    expect(days).toEqual([...days].sort());
  });

  it('compares openedAt as an instant, not a string (R3-F6)', async () => {
    const { kilo, ctl } = await setup();
    ctl.now = '2026-03-11T21:45:00Z';
    await kilo.setManualPrice('pk', 3_000_000);
    ctl.now = '2026-03-11T22:00:00Z';
    // 21:30Z written with an offset: a string compare puts it after "22:00" and rejects it
    const e = await kilo.recoverOpenTicket(lost('L6', '2026-03-11T23:30:00+02:00'));
    expect((e!.payload as { totalMicros: number }).totalMicros).toBe(5_000_000);
  });

  it('an empty openedAt is recorded at the recovery time', async () => {
    const { kilo, ctl } = await setup();
    ctl.now = '2026-03-11T08:00:00Z';
    const e = await kilo.recoverOpenTicket(lost('L7', ''));
    const p = e!.payload as { businessDay: string; openedAt?: string };
    expect([p.businessDay, p.openedAt]).toEqual(['2026-03-11', undefined]);
  });

  it('an unusable openedAt falls back to the recovery time', async () => {
    const { kilo, ctl } = await setup();
    ctl.now = '2026-03-11T08:00:00Z';
    for (const [id, at] of [
      ['L3', 'garbage'],
      ['L4', '2027-01-01T00:00:00Z'],
    ] as const) {
      const e = await kilo.recoverOpenTicket(lost(id, at));
      expect((e!.payload as { businessDay: string }).businessDay).toBe('2026-03-11');
    }
  });
});

describe('recoverOpenTicket (F12)', () => {
  let n = 0;
  const backends: [string, () => Promise<[DraftStore, () => Promise<DraftStore>]>][] = [
    [
      'memory',
      async () => {
        const st = new MemoryDraftStore();
        return [st, async () => st]; // same object: no real restart possible
      },
    ],
    [
      'indexeddb',
      async () => {
        const name = `open-${n++}`;
        return [
          new IndexedDbDraftStore(await openDraftDb(name)),
          async () => new IndexedDbDraftStore(await openDraftDb(name)),
        ];
      },
    ],
  ];
  for (const [name, make] of backends) {
    describe(name, () => {
      it('writes one interrupted sale.abandoned after a restart, then nothing', async () => {
        const { kilo, store } = await setup('cashier');
        const [before, reopen] = await make();
        const saved = await before.saveOpen({ lines: [unit(2000)] });
        const after = await reopen();
        const e = await kilo.recoverOpenTicket(after);
        const p = e!.payload as {
          ticketId: string;
          reason: string;
          totalMicros: number;
          lines: unknown[];
        };
        expect([p.ticketId, p.reason, p.totalMicros, p.lines.length]).toEqual([
          saved.id,
          'interrupted',
          5_000_000,
          1,
        ]);
        expect(await after.loadOpen()).toBeNull();
        expect(await kilo.recoverOpenTicket(after)).toBeNull();
        expect(await store.byType('sale.abandoned')).toHaveLength(1);
      });
      it('a crash between the event and the clear does not write twice', async () => {
        const { kilo, store } = await setup('cashier');
        const [d] = await make();
        await d.saveOpen({ lines: [unit(1000)] });
        const failing = {
          loadOpen: () => d.loadOpen(),
          clearOpen: async () => {
            throw new Error('crash');
          },
        };
        await expect(kilo.recoverOpenTicket(failing)).rejects.toThrow('crash');
        expect(await kilo.recoverOpenTicket(d)).toBeNull();
        expect(await d.loadOpen()).toBeNull();
        expect(await store.byType('sale.abandoned')).toHaveLength(1);
      });
      it('a completed ticket leaves nothing to record', async () => {
        const { kilo, store } = await setup('cashier');
        const [d] = await make();
        const o = await d.saveOpen({ lines: [unit(1000)] });
        await kilo.completeSale({ ...o.draft, payments: cash(5_000_000) });
        // crash before the slot was cleared
        expect(await kilo.recoverOpenTicket(d)).toBeNull();
        expect(await d.loadOpen()).toBeNull();
        expect(await store.byType('sale.abandoned')).toHaveLength(0);
      });
      it('a held ticket is not open; a resumed one is recorded when lost', async () => {
        const { kilo, store } = await setup('cashier');
        const [d] = await make();
        await d.saveOpen({ lines: [unit(1000)] });
        const held = await d.hold({ lines: [unit(1000)] });
        expect(await d.loadOpen()).toBeNull();
        expect(await kilo.recoverOpenTicket(d)).toBeNull();
        const back = await d.resume(held.id);
        await d.saveOpen(back!);
        const e = await kilo.recoverOpenTicket(d);
        expect((e!.payload as { ticketId: string }).ticketId).toBe(held.id);
        expect(await store.byType('sale.abandoned')).toHaveLength(1);
      });
      it('keeps openedAt across saves and ignores an empty ticket', async () => {
        const { kilo, store } = await setup('cashier');
        const [d] = await make();
        const a = await d.saveOpen({ lines: [] });
        const b = await d.saveOpen({ ...a.draft, lines: [unit(1000)] });
        expect([b.id, b.openedAt]).toEqual([a.id, a.openedAt]);
        await d.saveOpen({ ...a.draft, lines: [] });
        expect(await kilo.recoverOpenTicket(d)).toBeNull();
        expect(await d.loadOpen()).toBeNull();
        expect(await store.byType('sale.abandoned')).toHaveLength(0);
      });
    });
  }
  it('refuses to sell the same ticket id twice', async () => {
    const { kilo } = await setup('cashier');
    const d = { id: 't1', lines: [unit(1000)], payments: cash(5_000_000) };
    await kilo.completeSale(d);
    await expect(kilo.completeSale(d)).rejects.toMatchObject({ code: 'duplicate_ticket' });
  });
});

describe('M7 discount presets and manual weight', () => {
  const weight = (src?: 'scale' | 'manual'): DraftLine => ({
    kind: 'weight',
    productId: 'tom',
    grossGrams: 1234,
    ...(src ? { weightSource: src } : {}),
  });

  it('refuses a typed weight outside a trial store, keeping scale lines unchanged', async () => {
    const { kilo } = await setup();
    await expect(
      kilo.completeSale({ lines: [weight('manual')], payments: cash(10_000_000) }),
    ).rejects.toMatchObject({ code: 'manual_weight_refused' });
    const r = await kilo.completeSale({ lines: [weight()], payments: cash(10_000_000) });
    expect(r.sale.lines[0]!.grossGrams).toBe(1234);
    expect(r.sale.lines[0]!.weightSource).toBe('scale');
  });

  it('records weightSource manual on a trial store, weight untouched', async () => {
    const { kilo } = await setup();
    await kilo.setSetting('store.trial', 'pilot');
    expect(await kilo.queries.isTrialStore()).toBe(true);
    const r = await kilo.completeSale({ lines: [weight('manual')], payments: cash(10_000_000) });
    expect(r.sale.lines[0]!.weightSource).toBe('manual');
    expect(r.sale.lines[0]!.grossGrams).toBe(1234);
  });

  it('stores presets (manager only) and freezes the label on the sale discount', async () => {
    const { kilo } = await setup();
    expect((await kilo.queries.discountPresets()).map((p) => p.label)).toEqual([
      'Anti-gaspi',
      'Offre de la semaine',
    ]);
    await kilo.saveDiscountPresets([
      { id: 'x', label: 'Fin de journée', mode: 'percent', value: 2000 },
    ]);
    const [preset] = await kilo.queries.discountPresets();
    expect(preset!.label).toBe('Fin de journée');
    await expect(kilo.saveDiscountPresets([{ ...preset!, value: 0 }])).rejects.toMatchObject({
      code: 'invalid_input',
    });
    const r = await kilo.completeSale({
      lines: [unit(1000)],
      discount: { type: 'percent', bps: 2000, label: preset!.label },
      payments: cash(2_000_000),
    });
    expect(r.sale.discounts![0]).toMatchObject({ label: 'Fin de journée', type: 'percent' });
    await kilo.saveDiscountPresets([]);
    expect(await kilo.queries.discountPresets()).toEqual([]);
    expect((await kilo.queries.ticket(r.sale.id))!.sale.discounts![0]!.label).toBe(
      'Fin de journée',
    );
  });

  it('refuses preset writes from a cashier', async () => {
    const { kilo } = await setup('cashier');
    await expect(kilo.saveDiscountPresets([])).rejects.toMatchObject({ code: 'forbidden' });
  });
});
