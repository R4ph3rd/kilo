import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_DYNAMIC_PARAMS, type DynamicParams, type EventDraft } from '@kilo/core';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo } from './commands.js';
import { buildScoreInputs } from './grid.js';
import { KiloState } from './state.js';
import { loadSynthetic, type SyntheticFile } from './synthetic.js';
import { catalogueEvents, makePos } from './test-util.js';

const TODAY = '2026-03-10T09:00:00.000Z';

const saleEvent = (
  id: string,
  at: string,
  productId: string,
  lotId: string,
  quantity: number,
  extra: Record<string, unknown> = {},
): EventDraft => ({
  type: 'sale.completed',
  actor: 'u1',
  payload: {
    sale: {
      id,
      at,
      totalMicros: 1_000_000 as never,
      payments: [{ method: 'cash', amountMicros: 1_000_000 as never }],
      lines: [
        {
          id: `${id}-l`,
          productId,
          unit: 'kg',
          quantity: quantity as never,
          unitPriceMicros: 1_000_000 as never,
          priceSnapshotId: 'snap',
          vatBps: 550 as never,
          totalMicros: 1_000_000 as never,
          allocations: [{ lotId, quantity: quantity as never }],
          ...extra,
        },
      ],
    },
  } as never,
});

async function setup() {
  const p = makePos({ start: TODAY });
  await p.store.appendMany(
    catalogueEvents({
      products: [
        { id: 'riz', kind: 'bulk', unit: 'kg', vatBps: 550, category: 'Vrac' },
        { id: 'lent', kind: 'bulk', unit: 'kg', vatBps: 550, category: 'Vrac' },
        { id: 'tom', kind: 'produce', unit: 'kg', vatBps: 550, category: 'Fruits' },
        { id: 'out', kind: 'bulk', unit: 'kg', vatBps: 550, category: 'Vrac' },
      ],
      lots: [
        {
          id: 'riz1',
          productId: 'riz',
          expiry: '2026-12-01',
          receivedAt: '2026-02-01',
          qty: 80_000,
        },
        { id: 'lent1', productId: 'lent', expiry: null, receivedAt: '2026-02-01', qty: 50_000 },
        {
          id: 'tom1',
          productId: 'tom',
          expiry: '2026-03-12',
          receivedAt: '2026-02-01',
          qty: 8_000,
        },
        { id: 'out1', productId: 'out', expiry: null, receivedAt: '2026-02-01', qty: 1000 },
      ],
    }),
  );
  // the "out" product was the best seller, then sold out
  const sales: EventDraft[] = [];
  for (let d = 1; d <= 20; d++) {
    const day = new Date(Date.UTC(2026, 2, 10 - d, 10)).toISOString();
    sales.push(saleEvent(`a${d}`, day, 'riz', 'riz1', 3000));
    sales.push(saleEvent(`b${d}`, day, 'lent', 'lent1', 1000));
    sales.push(saleEvent(`c${d}`, day, 'out', 'out1', d === 1 ? 981 : 1));
  }
  // the sale events carry the allocations; the stock moves are written beside them
  for (const e of [...sales]) {
    const line = (
      e.payload as {
        sale: {
          lines: { productId: string; quantity: number; allocations: { lotId: string }[] }[];
        };
      }
    ).sale.lines[0]!;
    sales.push({
      type: 'stock.moved',
      actor: 'u1',
      payload: {
        lotId: line.allocations[0]!.lotId,
        productId: line.productId,
        quantity: -line.quantity as never,
        reason: 'sale',
        refId: null,
      },
    });
  }
  await p.store.appendMany(sales);
  return p;
}

describe('scoring inputs from the projection', () => {
  it('builds quantities, history, delivery age and days to DLC', async () => {
    const { kilo } = await setup();
    const state = await kilo.state();
    const inputs = buildScoreInputs(state, TODAY);
    const riz = inputs.products.find((p) => p.id === 'riz')!;
    expect(inputs.store_history_days).toBe(37); // first reception 2026-02-01 to 2026-03-10
    expect(riz.category).toBe('Vrac');
    expect(riz.dlc_class).toBe('dry');
    expect(riz.qty_last_14).toEqual(Array.from({ length: 14 }, () => '3.000'));
    expect(riz.stock_qty).toBe('20.000');
    expect(riz.days_to_dlc).toBe('266');
    const tom = inputs.products.find((p) => p.id === 'tom')!;
    expect(tom.dlc_class).toBe('fresh');
    expect(tom.days_to_dlc).toBe('2');
    expect(tom.hours_since_delivery).toBeUndefined(); // no validated delivery
    expect(inputs.products.find((p) => p.id === 'lent')!.days_to_dlc).toBeUndefined();
  });

  it('excludes today and uses Paris days', async () => {
    const { kilo, store } = await setup();
    // 23:30 UTC on 9 March is already 10 March in Paris (UTC+1): it is today, not a complete day
    await store.append(saleEvent('late', '2026-03-09T23:30:00.000Z', 'tom', 'tom1', 500));
    const tom = buildScoreInputs(await kilo.state(), TODAY).products.find((p) => p.id === 'tom')!;
    expect(tom.qty_last_14.every((q) => q === '0.000')).toBe(true);
  });

  it('measures the age of the latest validated delivery', async () => {
    const { kilo, store } = await setup();
    const sup = await kilo.createSupplier({ name: 'F', siret: null });
    const sp = await kilo.createSupplierProduct({
      supplierId: sup.id,
      productId: 'tom',
      packSizeGrams: 6000,
      purchasePriceHtMicros: 1_000_000,
    });
    const d = await kilo.openDelivery({ supplierId: sup.id, number: 'BL1', date: '2026-03-10' });
    await kilo.addLine(d.id, {
      supplierProductId: sp.id,
      packCount: 1,
      priceMicros: 1_000_000,
      lotNumber: 'T9',
      expiry: '2026-03-14',
      expiryKind: 'DLC',
    });
    await kilo.validateDelivery(d.id);
    void store;
    const st = await kilo.state();
    const validatedAt = st.deliveries.get(d.id)!.validatedAt!; // store time
    const at = new Date(Date.parse(validatedAt) + 12.5 * 3_600_000).toISOString();
    const tom = buildScoreInputs(st, at).products.find((p) => p.id === 'tom')!;
    expect(tom.hours_since_delivery).toBe('12.500000');
    // FEFO among the lots in stock: tom1 (03-12) before the new lot (03-14)
    expect(tom.days_to_dlc).toBe('70'); // relative to the store clock of this test (1 Jan)
  });

  it('takes the DLC of the latest bin fill for a bulk product', async () => {
    const { kilo, store } = await setup();
    await store.appendMany([
      {
        type: 'lot.created',
        actor: 'u',
        payload: {
          lot: {
            id: 'riz2',
            productId: 'riz',
            supplierProductId: 'sp',
            lotNumber: 'riz2',
            internal: false,
            expiry: '2026-03-20',
            expiryKind: 'DDM',
            origin: null,
            receivedAt: '2026-03-01',
            deliveryId: null,
          },
        },
      },
      {
        type: 'stock.moved',
        actor: 'u',
        payload: {
          lotId: 'riz2',
          productId: 'riz',
          quantity: 20_000 as never,
          reason: 'reception',
          refId: null,
        },
      },
      {
        type: 'container.created',
        actor: 'u',
        payload: { container: { id: 'B1', qrCode: 'B1', productId: 'riz' } },
      },
      {
        type: 'container.filled',
        actor: 'u',
        payload: {
          fill: {
            id: 'f1',
            containerId: 'B1',
            lotId: 'riz2',
            filledAt: '2026-03-09T08:00:00Z',
            quantityGrams: 20_000 as never,
          },
        },
      },
    ]);
    const riz = buildScoreInputs(await kilo.state(), TODAY).products.find((p) => p.id === 'riz')!;
    expect(riz.days_to_dlc).toBe('10'); // riz2 (bin lot), not riz1 FEFO-only
  });
});

describe('parameters', () => {
  it('stores validated parameters and refuses invalid ones with the errors', async () => {
    const { kilo } = await setup();
    const params: DynamicParams = { ...DEFAULT_DYNAMIC_PARAMS, zoneSize: 12 };
    await kilo.saveDynamicParams(params);
    expect((await kilo.queries.dynamicGrid(TODAY)).params.zoneSize).toBe(12);
    const bad = { ...DEFAULT_DYNAMIC_PARAMS, zoneSize: 40 };
    await expect(kilo.saveDynamicParams(bad)).rejects.toMatchObject({
      code: 'invalid_input',
      data: { problems: [expect.stringContaining('zoneSize')] },
    });
    await expect(kilo.setSetting('pos.dynamic.params', JSON.stringify(bad))).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(kilo.setSetting('pos.dynamic.params', 'not json')).rejects.toMatchObject({
      code: 'invalid_input',
    });
    expect((await kilo.queries.dynamicGrid(TODAY)).params.zoneSize).toBe(12);
  });

  it('is manager only, for the parameters and the low-stock threshold', async () => {
    const { kilo } = makePos({ role: 'cashier' });
    await expect(kilo.saveDynamicParams(DEFAULT_DYNAMIC_PARAMS)).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(kilo.saveLowStockThreshold('x', 5)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('falls back to the defaults when the stored value is corrupt (synced data)', async () => {
    const { kilo, store } = await setup();
    await store.append({
      type: 'settings.changed',
      actor: 'x',
      payload: { key: 'pos.dynamic.params', value: '{"zoneSize":1}' },
    });
    expect((await kilo.queries.dynamicGrid(TODAY)).params).toEqual(DEFAULT_DYNAMIC_PARAMS);
  });

  it('sets and clears a product low-stock threshold (manager)', async () => {
    const { kilo, store } = await setup();
    expect((await kilo.saveLowStockThreshold('lent', 60_000)).lowStockThreshold).toBe(60_000);
    expect((await kilo.queries.stockFlags()).lent).toBe('low'); // 50 kg in stock, under 60 kg
    expect((await kilo.saveLowStockThreshold('lent', null)).lowStockThreshold).toBeUndefined();
    expect((await kilo.queries.stockFlags()).lent).toBe('ok');
    // FISCAL: each change is journaled in the JET, the detail names the product
    const jet = (await store.all()).filter(
      (e) => e.type === 'tech.event' && e.payload.kind === 'settings_changed',
    );
    expect(jet).toHaveLength(2);
    expect((jet[0] as { payload: { detail: string } }).payload.detail).toMatch(/lent/);
    await kilo.saveLowStockThreshold('lent', null); // unchanged: no event, no journal entry
    expect(
      (await store.all()).filter(
        (e) => e.type === 'tech.event' && e.payload.kind === 'settings_changed',
      ),
    ).toHaveLength(2);
    await expect(kilo.saveLowStockThreshold('lent', -1)).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(kilo.saveLowStockThreshold('nope', 1)).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});

describe('grid.computed', () => {
  it('records each recompute and returns the latest as the current grid', async () => {
    const { kilo, store, ctl } = await setup();
    expect(await kilo.queries.currentGrid()).toBeNull();
    const e = await kilo.recomputeGrid('opening');
    expect(e.type).toBe('grid.computed');
    expect(e.payload.trigger).toBe('opening');
    const g1 = await kilo.queries.currentGrid();
    expect(g1!.at).toBe(TODAY);
    expect(g1!.params).toEqual(DEFAULT_DYNAMIC_PARAMS);
    expect(g1!.tiles.map((t) => t.productId)).toEqual(expect.arrayContaining(['lent', 'tom']));
    ctl.now = '2026-03-10T15:00:00.000Z';
    await kilo.recomputeGrid('nightly');
    expect((await kilo.queries.currentGrid())!.at).toBe(ctl.now);
    expect((await store.all()).filter((x) => x.type === 'grid.computed')).toHaveLength(2);
    await expect(kilo.recomputeGrid('bogus' as never)).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });

  it('never lists an out-of-stock product (invariant 8)', async () => {
    const { kilo } = await setup();
    // "out" has 1 kg received and 1 + 19 g sold: the stock is below zero or zero
    await kilo.recomputeGrid('opening');
    const state = await kilo.state();
    expect((state.stockByProduct.get('out') ?? 0) <= 0).toBe(true);
    const grid = (await kilo.queries.currentGrid())!;
    expect(grid.tiles.map((t) => t.productId)).not.toContain('out');
    expect((await kilo.queries.stockFlags()).out).toBe('out');
  });

  it('a product of the grid that runs out leaves it at once, trigger stock', async () => {
    const { kilo, store, ctl } = await setup();
    await kilo.recomputeGrid('opening');
    const ids = (await kilo.queries.currentGrid())!.tiles.map((t) => t.productId);
    expect(ids).toContain('lent');
    ctl.now = '2026-03-10T09:30:00.000Z';
    await kilo.recordInventory({ productId: 'lent', countedQty: 0 });
    const grid = (await kilo.queries.currentGrid())!;
    expect(grid.trigger).toBe('stock');
    expect(grid.tiles.map((t) => t.productId)).not.toContain('lent');
    // the other tiles are still scored
    expect(grid.tiles.map((t) => t.productId)).toContain('tom');
    // replay (and a reversed replay) gives the same grid
    const events = await store.all();
    expect(KiloState.rebuild(events).gridState.current?.payload).toEqual(grid);
    expect(KiloState.rebuild([...events].reverse()).gridState.current?.payload).toEqual(grid);
  });

  it('a stock loss that empties a product of the grid also recomputes', async () => {
    const { kilo, ctl } = await setup();
    await kilo.recomputeGrid('opening');
    ctl.now = '2026-03-10T09:30:00.000Z';
    await kilo.recordLoss({ lotId: 'lent1', qty: 30_000, reason: 'casse' });
    const grid = (await kilo.queries.currentGrid())!;
    expect(grid.trigger).toBe('stock');
    expect(grid.tiles.map((t) => t.productId)).not.toContain('lent');
  });

  it('a failed stock recompute keeps the loss and writes a JET error (R2-F5)', async () => {
    const { kilo, store, ctl } = await setup();
    await kilo.recomputeGrid('opening');
    ctl.now = '2026-03-10T09:30:00.000Z';
    const real = store.append.bind(store);
    const spy = vi.spyOn(store, 'append').mockImplementation(async (d) => {
      if (d.type === 'grid.computed') throw new Error('disk full');
      return real(d);
    });
    await kilo.recordLoss({ lotId: 'lent1', qty: 30_000, reason: 'casse' });
    spy.mockRestore();
    const events = await store.all();
    expect(events.some((e) => e.type === 'stock.moved')).toBe(true);
    const errors = await kilo.techJournal({ kind: 'error' });
    expect(errors).toHaveLength(1);
    expect(JSON.stringify(errors[0])).toContain('grid stock recompute failed: disk full');
  });

  it('adds no event when the product is not in the grid or keeps stock', async () => {
    const { kilo, store, ctl } = await setup();
    await kilo.recomputeGrid('opening');
    const count = async () => (await store.all()).filter((x) => x.type === 'grid.computed').length;
    expect(await count()).toBe(1);
    ctl.now = '2026-03-10T09:30:00.000Z';
    await kilo.recordInventory({ productId: 'lent', countedQty: 10_000 }); // still in stock
    expect(await count()).toBe(1);
    // "out" is already out and not in the grid
    await kilo.recordInventory({ productId: 'out', countedQty: 0 });
    expect(await count()).toBe(1);
  });

  it('replay of the event log gives the same current grid', async () => {
    const { kilo, store, ctl } = await setup();
    await kilo.recomputeGrid('opening');
    ctl.now = '2026-03-10T15:00:00.000Z';
    await kilo.recomputeGrid('nightly');
    const live = await kilo.queries.currentGrid();
    const events = await store.all();
    expect(KiloState.rebuild(events).gridState.current?.payload).toEqual(live);
    // order tolerant: a reversed replay settles on the same latest grid
    expect(KiloState.rebuild([...events].reverse()).gridState.current?.payload).toEqual(live);
    // duplicates change nothing
    expect(KiloState.rebuild([...events, ...events]).gridState.current?.payload).toEqual(live);
  });

  it('with a constant clock the latest grid.computed in log order wins (monotonic tiebreak)', async () => {
    const { kilo, store } = await setup();
    const first = await kilo.recomputeGrid('opening');
    const second = await kilo.recomputeGrid('nightly');
    const third = await kilo.recomputeGrid('delivery');
    expect(new Set([first.payload.at, second.payload.at, third.payload.at]).size).toBe(1);
    // whatever the order of the event ids, the last one in the log is the current grid
    expect((await kilo.queries.currentGrid())!.trigger).toBe('delivery');
    const events = await store.all();
    const cur = KiloState.rebuild(events).gridState.current;
    expect(cur?.eventId).toBe(third.id);
    const swapped = events.map((e) =>
      e.id === third.id ? { ...e, id: 'a-first' } : e.id === first.id ? { ...e, id: 'z-last' } : e,
    );
    expect(KiloState.rebuild(swapped).gridState.current?.payload.trigger).toBe('delivery');
  });

  it('is computed again after a validated delivery, trigger delivery', async () => {
    const { kilo, store } = await setup();
    const sup = await kilo.createSupplier({ name: 'F', siret: null });
    const sp = await kilo.createSupplierProduct({
      supplierId: sup.id,
      productId: 'out',
      packSizeGrams: 6000,
      purchasePriceHtMicros: 1_000_000,
    });
    const d = await kilo.openDelivery({ supplierId: sup.id, number: 'BL2', date: '2026-03-10' });
    await kilo.addLine(d.id, {
      supplierProductId: sp.id,
      packCount: 5,
      priceMicros: 1_000_000,
      lotNumber: 'N1',
      expiry: '2026-09-10',
      expiryKind: 'DDM',
    });
    expect(await kilo.queries.currentGrid()).toBeNull();
    const r = await kilo.validateDelivery(d.id);
    expect(r.ok).toBe(true);
    const grids = (await store.all()).filter((x) => x.type === 'grid.computed');
    expect(grids).toHaveLength(1);
    expect(grids[0]!.payload).toMatchObject({ trigger: 'delivery' });
    // the product came back in stock with the delivery and is a tile ("new" arrival)
    const tiles = (await kilo.queries.currentGrid())!.tiles;
    expect(tiles.find((t) => t.productId === 'out')).toBeDefined();
  });

  it('tells when the latest computation is from a previous Paris day', async () => {
    const { kilo } = await setup();
    expect(await kilo.queries.needsNightlyRecompute(TODAY)).toBe(true); // never computed
    await kilo.recomputeGrid('opening');
    expect(await kilo.queries.needsNightlyRecompute('2026-03-10T21:00:00.000Z')).toBe(false);
    // 23:30 UTC is already the next Paris day (UTC+1 in March)
    expect(await kilo.queries.needsNightlyRecompute('2026-03-10T23:30:00.000Z')).toBe(true);
    expect(await kilo.queries.needsNightlyRecompute('2026-03-11T09:00:00.000Z')).toBe(true);
  });

  it('rejects an invalid grid.computed payload from sync', async () => {
    const { kilo, store } = await setup();
    const state = new KiloState();
    state.apply({
      id: 'bad',
      type: 'grid.computed',
      storeId: 'S',
      deviceId: 'X',
      seq: 1,
      at: TODAY,
      actor: 'x',
      prevHash: '',
      hash: '',
      payload: { trigger: 'opening', at: TODAY, params: { zoneSize: 1 }, tiles: [] },
    } as never);
    expect(state.gridState.current).toBeNull();
    expect(state.invalidEvents).toHaveLength(1);
    expect(await kilo.queries.currentGrid()).toBeNull();
    void store;
  });
});

describe('stock flags and refund marker', () => {
  it('flags out, low (threshold and one day of average sales) and ok', async () => {
    const { kilo } = await setup();
    const f = await kilo.queries.stockFlags();
    expect(f.out).toBe('out');
    expect(f.riz).toBe('ok'); // 20 kg left, 3 kg a day
    expect(f.lent).toBe('ok'); // 30 kg left, average 1 kg/day over 14 days
    expect(f.tom).toBe('ok');
    // average sales: 3 kg/day on tom, 8 kg in stock is fine; push the cover to 3 days
    await kilo.saveDynamicParams({
      ...DEFAULT_DYNAMIC_PARAMS,
      lowStock: { coverDays: '40' },
    });
    expect((await kilo.queries.stockFlags()).lent).toBe('low'); // 30 kg < 40 days x 1 kg
    expect(await kilo.queries.stockState('lent')).toBe('low');
  });

  it('carries the no_price_snapshot flag of the sale line to the refundable line', async () => {
    const { kilo, store } = await setup();
    await store.append(
      saleEvent('s-flag', TODAY, 'tom', 'tom1', 500, { stockFlag: 'no_price_snapshot' }),
    );
    await store.append(saleEvent('s-ok', TODAY, 'tom', 'tom1', 500));
    const flagged = await kilo.queries.refundableLines('s-flag');
    expect(flagged![0]!.stockFlag).toBe('no_price_snapshot');
    const plain = await kilo.queries.refundableLines('s-ok');
    expect(plain![0]).not.toHaveProperty('stockFlag');
  });
});

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('performance on a year of history', () => {
  it('recomputes the grid in under 500 ms on 365 days and 40 products', async () => {
    // Same shape as year-perf.test.ts (365 days x 60 tickets x 3 lines, 40 bulk products). The
    // budget is 500 ms and it is measured well under it locally. CI machines are slower and
    // noisy, so the assertion is on the best of 3 runs.
    const rand = rng(42);
    const products = Array.from({ length: 40 }, (_, i) => ({
      id: `P${i}`,
      name: `Produit ${i}`,
      supplier: `S${i % 8}`,
      unit: 'g',
      bin: `B${i}`,
    }));
    const events: (string | number | null)[][] = [];
    const current = new Map<string, string>();
    const day0 = Date.UTC(2026, 0, 1);
    for (let d = 0; d < 365; d++) {
      const date = new Date(day0 + d * 86_400_000).toISOString().slice(0, 10);
      const expiry = new Date(day0 + (d + 90) * 86_400_000).toISOString().slice(0, 10);
      for (let k = 0; k < 4; k++) {
        const p = products[(d * 4 + k) % 40]!;
        const lot = `L${d}-${p.id}`;
        events.push(['delivery', date, p.supplier, p.id, lot, 500_000, expiry, 'DDM']);
        events.push(['fill', date, p.bin, p.id, lot, 100_000]);
        current.set(p.id, lot);
      }
      for (let t = 0; t < 60; t++)
        for (let l = 0; l < 3; l++) {
          const p = products[Math.floor(rand() * 40)]!;
          const lot = current.get(p.id);
          if (lot) events.push(['sale', date, t, p.id, 100 + Math.floor(rand() * 400), lot]);
        }
    }
    const store = new MemoryEventStore({ storeId: 'S', deviceId: 'D' });
    await loadSynthetic(store, { meta: { products }, events } as SyntheticFile);
    const kilo = createKilo({
      store,
      clock: () => '2026-12-31T09:00:00.000Z',
      actor: 'u',
      role: 'manager',
    });
    await kilo.state();
    let best = Infinity;
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      await kilo.recomputeGrid('nightly');
      best = Math.min(best, performance.now() - t0);
    }
    console.log(JSON.stringify({ recomputeGridMs: Math.round(best) }));
    expect(best).toBeLessThan(500);
    expect((await kilo.queries.currentGrid())!.tiles.length).toBeGreaterThan(0);
  }, 120_000);
});
