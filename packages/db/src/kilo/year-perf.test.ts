import { describe, expect, it } from 'vitest';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo } from './commands.js';
import { loadSynthetic, type SyntheticFile } from './synthetic.js';

/**
 * One year of a bulk store, generated here so CI always runs it (never skipped).
 * Size: 365 days x 60 tickets x 3 lines, plus deliveries, fills and waste, about 90 000 events
 * (the K-PLT review probe on 207 896 events measured the same code paths; this is the same
 * shape at roughly 40 % of the volume, to keep the CI run short).
 */
const DAYS = 365;
const TICKETS_PER_DAY = 60;
const PRODUCTS = 40;

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function yearData(): SyntheticFile {
  const rand = rng(42);
  const products = Array.from({ length: PRODUCTS }, (_, i) => ({
    id: `P${i}`,
    name: `Produit ${i}`,
    supplier: `S${i % 8}`,
    unit: 'g',
    bin: `B${i}`,
  }));
  const events: (string | number | null)[][] = [];
  const current = new Map<string, string>();
  const day0 = Date.UTC(2026, 0, 1);
  for (let d = 0; d < DAYS; d++) {
    const date = new Date(day0 + d * 86_400_000).toISOString().slice(0, 10);
    const expiry = new Date(day0 + (d + 90) * 86_400_000).toISOString().slice(0, 10);
    for (let k = 0; k < 4; k++) {
      const p = products[(d * 4 + k) % PRODUCTS]!;
      const lot = `L${d}-${p.id}`;
      events.push(['delivery', date, p.supplier, p.id, lot, 500_000, expiry, 'DDM']);
      events.push(['fill', date, p.bin, p.id, lot, 100_000]);
      current.set(p.id, lot);
    }
    for (let t = 0; t < TICKETS_PER_DAY; t++) {
      for (let l = 0; l < 3; l++) {
        const p = products[Math.floor(rand() * PRODUCTS)]!;
        const lot = current.get(p.id);
        if (lot) events.push(['sale', date, t, p.id, 100 + Math.floor(rand() * 400), lot]);
      }
    }
    const w = products[d % PRODUCTS]!;
    if (current.get(w.id)) events.push(['waste', date, w.id, current.get(w.id)!, 50, 'perte']);
  }
  return { meta: { products }, events };
}

function busiestLot(data: SyntheticFile): string {
  const n = new Map<string, number>();
  for (const r of data.events)
    if (r[0] === 'sale') n.set(r[5] as string, (n.get(r[5] as string) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]![0];
}

const timed = async <T>(fn: () => Promise<T>): Promise<[T, number]> => {
  const t0 = performance.now();
  const r = await fn();
  return [r, performance.now() - t0];
};

describe('year of history, generated in the test', () => {
  it('keeps commands, queries and imports within budget', async () => {
    const data = yearData();
    const store = new MemoryEventStore({ storeId: 'S', deviceId: 'D' });
    const [, loadMs] = await timed(() => loadSynthetic(store, data));
    const total = (await store.since(0)).cursor;
    expect(total).toBeGreaterThan(50_000);

    const kilo = createKilo({ store, clock: () => '2026-12-31T09:00:00.000Z', actor: 'u' });
    const [, buildMs] = await timed(() => kilo.state()); // one-off projection build at start-up

    // traceLot on the busiest lot
    const lot = busiestLot(data);
    const [trace, traceMs] = await timed(() => kilo.queries.traceLot(lot));
    expect(trace!.sales.length).toBeGreaterThan(0);
    expect(traceMs).toBeLessThan(1000);

    // scan and addLine at the end of the year
    const supplier = await kilo.createSupplier({ name: 'Terres du Sud', siret: '12345678901234' });
    const product = await kilo.createProduct({
      name: 'Lentilles vertes 500 g',
      category: 'Épicerie',
      kind: 'packaged',
      saleUnit: 'piece',
      vatBps: 550,
      allergens: [],
    });
    const sp = await kilo.createSupplierProduct({
      supplierId: supplier.id,
      productId: product.id,
      gtin: '3017620422003',
      packSizeUnits: 12_000,
      purchasePriceHtMicros: 1_000_000,
    });
    const delivery = await kilo.openDelivery({
      supplierId: supplier.id,
      number: 'BL-YEAR',
      date: '2026-12-31',
    });
    let scanMax = 0;
    let addMax = 0;
    for (let i = 0; i < 20; i++) {
      const [r, s] = await timed(() =>
        kilo.scan(delivery.id, `(01)03017620422003(10)LOT${i}(17)271231`),
      );
      expect(r.match.step).not.toBe('none');
      const [, a] = await timed(() =>
        kilo.addLine(delivery.id, {
          supplierProductId: sp.id,
          packCount: 1,
          netUnits: 12_000,
          priceMicros: 1_000_000,
          lotNumber: `LOT${i}`,
          expiry: '2027-12-31',
          expiryKind: 'DLC',
        }),
      );
      scanMax = Math.max(scanMax, s);
      addMax = Math.max(addMax, a);
    }
    expect(scanMax).toBeLessThan(300);
    expect(addMax).toBeLessThan(300);

    // state() after a command only applies what is new
    const [, stateMs] = await timed(() => kilo.state());
    expect(stateMs).toBeLessThan(50);

    // importRemote of 5 000 events into the year store
    const remote = new MemoryEventStore({ storeId: 'S', deviceId: 'R' });
    for (let i = 0; i < 5; i++) {
      await remote.appendMany(
        Array.from({ length: 1000 }, () => ({
          type: 'cash.drawer_opened' as const,
          actor: 'r',
          payload: { reason: 'manual' as const },
        })),
      );
    }
    const incoming = await remote.all();
    const sizeBefore = (await store.since(0)).cursor;
    const [res, importMs] = await timed(() => store.importRemote(incoming));
    expect(res.imported).toBe(5000);
    expect(sizeBefore).toBeGreaterThanOrEqual(50_000);
    expect(importMs).toBeLessThan(2000);
    const again = await store.importRemote(incoming);
    expect(again).toMatchObject({ imported: 0, duplicates: 5000 });

    // the imports are applied by the next command (F2 stays fixed)
    const [st] = await timed(() => kilo.state());
    expect(st.eventCount).toBeGreaterThanOrEqual(sizeBefore + 5000);

    console.log(
      JSON.stringify({
        events: total,
        loadMs: Math.round(loadMs),
        buildMs: Math.round(buildMs),
        traceMs: Math.round(traceMs),
        scanMaxMs: Math.round(scanMax),
        addLineMaxMs: Math.round(addMax),
        stateMs: Math.round(stateMs),
        importMs: Math.round(importMs),
      }),
    );
  }, 300_000);
});
