import { describe, expect, it } from 'vitest';
import { decodePinned, encodePinned } from '@kilo/core';
import { KiloState } from './state.js';
import { KiloError } from './errors.js';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo } from './commands.js';
import { catalogueEvents, makePos } from './test-util.js';

const DAY1 = '2026-03-10T09:00:00.000Z';

async function setup(role: 'manager' | 'cashier' = 'manager') {
  const p = makePos({ role, start: DAY1 });
  await p.store.appendMany(
    catalogueEvents({
      products: [
        { id: 'a', kind: 'bulk', unit: 'kg', vatBps: 550 },
        { id: 'b', kind: 'bulk', unit: 'kg', vatBps: 550 },
      ],
      lots: [
        { id: 'la', productId: 'a', expiry: null, receivedAt: '2026-03-01T08:00:00Z', qty: 9000 },
      ],
      prices: [
        { id: 's1', productId: 'a', unitPriceMicros: 10_000_000, from: '2026-03-01T00:00:00Z' },
      ],
    }),
  );
  return p;
}

describe('settings projection', () => {
  it('last write wins and survives a rebuild', async () => {
    const { kilo, store } = await setup();
    await kilo.setSetting('pos.pinned', encodePinned(['b', 'a']));
    await kilo.setSetting('pos.weighedLayout', '2IIIIIPPPPPPC');
    await kilo.setSetting('pos.weighedLayout', '2IIIIIWWWWWWC');
    await kilo.setSetting('lowStock:a', 2000);
    const s = await kilo.queries.settings();
    expect(s['pos.weighedLayout']).toBe('2IIIIIWWWWWWC');
    expect(decodePinned(s['pos.pinned'])).toEqual(['b', 'a']);
    expect(s['lowStock:a']).toBe(2000);
    const rebuilt = KiloState.rebuild((await store.since(0)).events);
    expect(Object.fromEntries(rebuilt.settings)).toEqual(s);
  });

  it('skips a write equal to the current value', async () => {
    const { kilo, store } = await setup();
    await kilo.setSetting('k', 1);
    const n = (await store.since(0)).events.length;
    await kilo.setSetting('k', 1);
    expect((await store.since(0)).events.length).toBe(n);
  });

  it('shows another device changes after import, in event order', async () => {
    const a = await setup();
    const b = makePos({ deviceId: 'E', start: DAY1 });
    await a.kilo.setSetting('pos.pinned', encodePinned(['a']));
    const { events } = await a.store.since(0);
    await b.store.importRemote(events);
    expect(decodePinned((await b.kilo.queries.settings())['pos.pinned'])).toEqual(['a']);
    // duplicate import is idempotent
    await b.store.importRemote(events);
    expect(decodePinned((await b.kilo.queries.settings())['pos.pinned'])).toEqual(['a']);
  });

  it('is manager only and validates the value', async () => {
    const c = await setup('cashier');
    await expect(c.kilo.setSetting('pos.pinned', '[]')).rejects.toMatchObject({
      code: 'forbidden',
    });
    const { kilo } = await setup();
    for (const v of [1.5, NaN, {}, [], undefined])
      await expect(kilo.setSetting('k', v as never)).rejects.toBeInstanceOf(KiloError);
    await expect(kilo.setSetting('', 1)).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('keeps the low-stock threshold feeding stockState', async () => {
    const { kilo } = await setup();
    expect(await kilo.queries.stockState('a')).toBe('ok');
    await kilo.setSetting('lowStock:a', 20_000);
    expect(await kilo.queries.stockState('a')).toBe('low');
  });
});

describe('product item code', () => {
  it('sets, looks up, moves and clears a code', async () => {
    const { kilo } = await setup();
    await kilo.assignItemCode('a', '00123');
    expect((await kilo.queries.productByItemCode('00123'))?.id).toBe('a');
    expect(await kilo.queries.productByItemCode('999')).toBeNull();
    await kilo.assignItemCode('a', '00124');
    expect(await kilo.queries.productByItemCode('00123')).toBeNull();
    expect((await kilo.queries.productByItemCode('00124'))?.id).toBe('a');
    await kilo.assignItemCode('b', '00123');
    expect((await kilo.queries.productByItemCode('00123'))?.id).toBe('b');
    await kilo.assignItemCode('a', null);
    expect(await kilo.queries.productByItemCode('00124')).toBeNull();
    expect((await kilo.state()).products.get('a')?.itemCode).toBeUndefined();
  });

  it('rejects duplicates and bad codes', async () => {
    const { kilo } = await setup();
    await kilo.assignItemCode('a', '1');
    await expect(kilo.assignItemCode('b', '1')).rejects.toMatchObject({ code: 'item_code_taken' });
    await kilo.assignItemCode('a', '1'); // same owner: no-op
    for (const c of ['', 'ab', '12345678901234'])
      await expect(kilo.assignItemCode('b', c)).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(kilo.assignItemCode('zz', '5')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('is manager only and enforced on createProduct', async () => {
    const c = await setup('cashier');
    await expect(c.kilo.assignItemCode('a', '7')).rejects.toMatchObject({ code: 'forbidden' });
    const { kilo } = await setup();
    const input = {
      name: 'X',
      category: 'Vrac',
      kind: 'bulk' as const,
      saleUnit: 'kg' as const,
      vatBps: 550,
      allergens: [],
      itemCode: '42',
    };
    const p = await kilo.createProduct(input);
    expect((await kilo.queries.productByItemCode('42'))?.id).toBe(p.id);
    await expect(kilo.createProduct(input)).rejects.toMatchObject({ code: 'item_code_taken' });
  });

  it('survives rebuild', async () => {
    const { kilo, store } = await setup();
    await kilo.assignItemCode('a', '5');
    const r = KiloState.rebuild((await store.since(0)).events);
    expect(r.productByItemCode.get('5')).toBe('a');
  });
});

describe('business-day queries', () => {
  it('numbers tickets per device without reset, and moves to the next day after the Z', async () => {
    const { kilo, ctl } = await setup();
    const sell = () =>
      kilo.completeSale({
        lines: [{ kind: 'unit', productId: 'a', quantityMilli: 1000 }],
        payments: [{ method: 'cash', amountMicros: 20_000_000 }],
      });
    expect(await kilo.queries.currentBusinessDay()).toBe('2026-03-10');
    expect(await kilo.queries.nextTicketNumber()).toBe(1);
    expect((await sell()).sale.ticketNumber).toBe(1);
    expect(await kilo.queries.nextTicketNumber()).toBe(2);
    expect(await kilo.queries.nextTicketNumber('other')).toBe(1);

    ctl.now = '2026-03-10T18:00:00.000Z';
    await kilo.closeDay(10_000_000, 0);
    // same calendar day, but closed: the next sale belongs to the next business day
    expect(await kilo.queries.currentBusinessDay()).toBe('2026-03-11');
    expect(await kilo.queries.nextTicketNumber()).toBe(2);
    const after = await sell();
    expect(after.sale.businessDay).toBe('2026-03-11');
    expect(after.sale.ticketNumber).toBe(2);
    expect(await kilo.queries.nextTicketNumber()).toBe(3);
    // another device is not affected by this device's Z
    expect(await kilo.queries.currentBusinessDay('other')).toBe('2026-03-10');
  });

  it('late Z: the Z of a forgotten day holds its own sales, later days stay on their day', async () => {
    const { kilo, ctl } = await setup();
    const sell = () =>
      kilo.completeSale({
        lines: [{ kind: 'unit', productId: 'a', quantityMilli: 1000 }],
        payments: [{ method: 'cash', amountMicros: 20_000_000 }],
      });
    await sell();
    ctl.now = '2026-03-10T15:00:00.000Z';
    await sell();
    ctl.now = '2026-03-11T10:00:00.000Z';
    const d11 = await sell();
    expect(d11.sale.businessDay).toBe('2026-03-11');
    expect(await kilo.queries.oldestUnclosedDay()).toBe('2026-03-10');
    // later day refused while an earlier one has activity, and a future day is refused
    await expect(kilo.closeDay(0, 0, '2026-03-11')).rejects.toMatchObject({
      code: 'earlier_day_unclosed',
    });
    await expect(kilo.closeDay(0, 0, '2026-03-12')).rejects.toBeInstanceOf(KiloError);
    ctl.now = '2026-03-11T11:00:00.000Z';
    const z = await kilo.closeDay(0, 0); // defaults to the oldest unclosed day
    expect(z.day).toBe('2026-03-10');
    expect(z.z.salesCount).toBe(2);
    expect(await kilo.queries.currentBusinessDay()).toBe('2026-03-11');
    expect(await kilo.queries.oldestUnclosedDay()).toBe('2026-03-11');
    const next = await sell();
    expect(next.sale.businessDay).toBe('2026-03-11');
    expect(next.sale.ticketNumber).toBe(4);
    const z11 = await kilo.closeDay(0, 0);
    expect([z11.day, z11.z.salesCount]).toEqual(['2026-03-11', 2]);
  });

  it('a price snapshot starting in the future is not the fallback price', async () => {
    const p = makePos({ start: DAY1 });
    await p.store.appendMany(
      catalogueEvents({
        products: [{ id: 'a', kind: 'bulk', unit: 'kg', vatBps: 550 }],
        lots: [],
        prices: [
          { id: 'f', productId: 'a', unitPriceMicros: 9_000_000, from: '2026-03-11T00:00:00Z' },
        ],
      }),
    );
    expect(await p.kilo.queries.priceOf('a')).toBeNull();
  });
});

describe('settingsAt / saleSettings (FISCAL)', () => {
  async function timed() {
    const ctl = { now: '2026-03-10T09:00:00.000Z' };
    let n = 0;
    const store = new MemoryEventStore({
      storeId: 'S',
      deviceId: 'D',
      now: () => ctl.now,
      newId: () => `ev${++n}`,
    });
    let k = 0;
    const kilo = createKilo({
      store,
      clock: () => ctl.now,
      actor: 'u1',
      role: 'manager',
      deviceId: 'D',
      newId: () => `id${++k}`,
    });
    await store.appendMany(
      catalogueEvents({
        products: [{ id: 'a', kind: 'bulk', unit: 'kg', vatBps: 550 }],
        lots: [
          { id: 'la', productId: 'a', expiry: null, receivedAt: '2026-03-01T08:00:00Z', qty: 9000 },
        ],
        prices: [
          { id: 's1', productId: 'a', unitPriceMicros: 10_000_000, from: '2026-03-01T00:00:00Z' },
        ],
      }),
    );
    return { kilo, ctl, store };
  }
  const sell = (kilo: Awaited<ReturnType<typeof timed>>['kilo'], id: string) =>
    kilo.completeSale({
      id,
      lines: [{ kind: 'label_weight', productId: 'a', grams: 500 }],
      payments: [{ method: 'cash', amountMicros: 5_000_000 }],
    });

  it('returns the mention in force at the sale, not the current one', async () => {
    const { kilo, ctl, store } = await timed();
    await kilo.setSetting('store.receiptFooter', 'old');
    ctl.now = '2026-03-10T10:00:00.000Z';
    await sell(kilo, 't1');
    ctl.now = '2026-03-10T11:00:00.000Z';
    await kilo.setSetting('store.receiptFooter', 'new');
    await kilo.setSetting('store.address', '1 rue X');
    expect((await kilo.queries.saleSettings('t1'))?.['store.receiptFooter']).toBe('old');
    // key never set at the sale instant is absent
    expect(await kilo.queries.saleSettings('t1')).not.toHaveProperty('store.address');
    expect((await kilo.queries.settings())['store.receiptFooter']).toBe('new');
    expect(await kilo.queries.settingsAt('2026-03-10T12:00:00.000Z')).toMatchObject({
      'store.receiptFooter': 'new',
      'store.address': '1 rue X',
    });
    expect(
      (await kilo.queries.settingsAt('2026-03-01T00:00:00.000Z'))['store.receiptFooter'],
    ).toBeUndefined();
    expect(await kilo.queries.saleSettings('nope')).toBeNull();
    // survives a rebuild
    const rebuilt = KiloState.rebuild((await store.since(0)).events);
    expect(rebuilt.settingsHistory.get('store.receiptFooter')?.map((c) => c.value)).toEqual([
      'old',
      'new',
    ]);
  });

  it('a change at exactly the sale instant is in force (at or before)', async () => {
    const { kilo, ctl } = await timed();
    ctl.now = '2026-03-10T10:00:00.000Z';
    await kilo.setSetting('store.receiptFooter', 'same-instant');
    await sell(kilo, 't1');
    expect((await kilo.queries.saleSettings('t1'))?.['store.receiptFooter']).toBe('same-instant');
    expect(
      (await kilo.queries.settingsAt('2026-03-10T09:59:59.999Z'))['store.receiptFooter'],
    ).toBeUndefined();
  });

  it('is independent of event arrival order', async () => {
    const { kilo, store } = await timed();
    await kilo.setSetting('k', 'a');
    const evs = (await store.since(0)).events.filter((e) => e.type === 'settings.changed');
    const mk = (list: typeof evs) => {
      const s = new KiloState();
      for (const e of list) s.apply(e);
      return s.settingsHistory.get('k');
    };
    const e2 = {
      ...evs[0]!,
      id: 'zz',
      at: '2026-03-10T08:00:00.000Z',
      payload: { key: 'k', value: 'b' },
    };
    expect(mk([evs[0]!, e2])).toEqual(mk([e2, evs[0]!]));
    expect(mk([evs[0]!, evs[0]!, e2])).toEqual(mk([e2, evs[0]!]));
  });
});
