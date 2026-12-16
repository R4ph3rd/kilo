import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fromBase64Url, SimulatedSigner, type Verifier } from '@kilo/core';
import { addDays } from './dates.js';
import { KiloError } from './errors.js';
import { loadPilotDataset, PilotMismatchError, type PilotDataset } from './pilot-seed.js';
import { makePos } from './test-util.js';

const simVerifier = async (jwk: Record<string, unknown>): Promise<Verifier> =>
  new SimulatedSigner(new TextDecoder().decode(fromBase64Url(String(jwk.x)) ?? new Uint8Array()));

const FX = resolve(__dirname, '../../../../analytics/fixtures');
const BASE_DAY = '2026-11-23'; // a Monday
const read = (name: string): PilotDataset =>
  JSON.parse(readFileSync(resolve(FX, name), 'utf8')) as PilotDataset;

function fresh() {
  const p = makePos({
    role: 'manager',
    start: '2026-10-01T00:00:00.000Z',
    signer: new SimulatedSigner('pilot-register'),
    auditVerifier: simVerifier,
  });
  const opts = {
    baseDay: BASE_DAY,
    setClock: (iso: string) => {
      p.ctl.now = iso;
    },
    store: p.store,
  };
  return { ...p, opts };
}

/** Independent recomputation of per-lot stock from the dataset (FEFO, bin latest fill first). */
function recompute(ds: PilotDataset) {
  const productOf = new Map(ds.products.map((p) => [p.ref, p]));
  const sp = new Map(ds.supplier_products.map((s) => [s.ref, s]));
  interface L {
    line: string;
    product: string;
    expiry: number | null;
    at: number; // sortable reception moment
    qty: number;
    fillAt: number; // moment of the latest bin fill, -1 none
  }
  const lots = new Map<string, L>();
  const stamp = (day: number, time: string) => day * 1_000_000 + Number(time.replaceAll(':', ''));
  type Ev = { at: number; order: number; run: () => void };
  const evs: Ev[] = [];
  for (const d of ds.deliveries)
    for (const l of d.lines)
      evs.push({
        at: stamp(d.day, d.time),
        order: 0,
        run: () => {
          const s = sp.get(l.supplier_product)!;
          const p = productOf.get(l.product)!;
          const qty =
            p.sale_unit === 'kg'
              ? (l.net_weight_grams ?? s.pack_size_grams! * l.pack_count)
              : (l.net_units ?? s.pack_size_units! * l.pack_count);
          lots.set(l.ref, {
            line: l.ref,
            product: l.product,
            expiry: l.expiry_day,
            at: stamp(d.day, d.time),
            qty,
            fillAt: -1,
          });
        },
      });
  const container = new Map(ds.containers.map((c) => [c.ref, c]));
  for (const f of ds.bin_fills)
    evs.push({
      at: stamp(f.day, f.time),
      order: 1,
      run: () => {
        void container.get(f.container);
        lots.get(f.lot_line)!.fillAt = stamp(f.day, f.time);
      },
    });
  for (const l of ds.losses)
    evs.push({
      at: stamp(l.day, l.time),
      order: 3,
      run: () => (lots.get(l.lot_line)!.qty -= l.quantity),
    });
  for (const t of ds.sales)
    evs.push({
      at: stamp(t.day, t.time),
      order: 4,
      run: () => {
        for (const line of t.lines) {
          let need =
            line.kind === 'weight' ? line.gross_grams - line.tare_grams : line.quantity_milli;
          const p = productOf.get(line.product)!;
          const mine = [...lots.values()].filter((x) => x.product === line.product && x.qty > 0);
          const byFefo = (a: L, b: L) =>
            (a.expiry ?? 1e9) - (b.expiry ?? 1e9) || a.at - b.at || (a.line < b.line ? -1 : 1);
          let order: L[];
          if (p.kind === 'bulk') {
            const filled = mine.filter((x) => x.fillAt >= 0).sort((a, b) => b.fillAt - a.fillAt);
            const rest = mine.filter((x) => x.fillAt < 0).sort(byFefo);
            order = [...filled, ...rest];
          } else order = mine.sort(byFefo);
          for (const l of order) {
            if (need <= 0) break;
            const take = Math.min(need, l.qty);
            l.qty -= take;
            need -= take;
          }
        }
      },
    });
  evs.sort((a, b) => a.at - b.at || a.order - b.order);
  for (const e of evs) e.run();
  return lots;
}

describe.each([['pilot_bulk.json'], ['pilot_greengrocer.json']])('loadPilotDataset %s', (file) => {
  it('replays through the real commands, audit clean, stock and lots match, second load refused', async () => {
    const ds = read(file);
    const { kilo, store, opts } = fresh();
    const t0 = Date.now();
    const r = await loadPilotDataset(kilo, ds, opts);
    const seconds = (Date.now() - t0) / 1000;
    console.log(`[K-PLT-057] ${file}: loaded in ${seconds.toFixed(1)} s`);

    expect(r.tickets).toBe(ds.sales.length);
    expect(r.refunds).toBe(ds.refunds.length);
    expect(r.closures).toBe(ds.closes.length);
    const s = await kilo.state();
    expect(s.salesById.size).toBe(ds.sales.length);
    expect(s.closures.size).toBe(ds.closes.length);
    let refunds = 0;
    for (const l of s.refundsBySale.values()) refunds += l.length;
    expect(refunds).toBe(ds.refunds.length);
    expect(s.trialStore).toBe(true);
    expect(s.settings.get('store.name')).toBe(ds.store.name);
    expect((await kilo.techJournal()).some((e) => e.detail === 'store.trial')).toBe(true);

    // every ticket and Z is signed
    const events = await store.all();
    for (const e of events) {
      if (e.type === 'sale.completed') expect(e.payload.sale.signature).toBeTruthy();
      if (e.type === 'sale.refunded' || e.type === 'day.closed')
        expect(e.payload.signature).toBeTruthy();
    }

    // stock per lot and per product match the recomputation
    const lots = recompute(ds);
    const lotIdOfLine = new Map<string, string>();
    // lots are created in delivery line order: match by (product, lot number or received date order)
    const created = events.filter((e) => e.type === 'lot.created');
    let i = 0;
    for (const d of ds.deliveries)
      for (const l of d.lines)
        lotIdOfLine.set(l.ref, (created[i++]!.payload as { lot: { id: string } }).lot.id);
    const productId = new Map<string, string>();
    for (const e of events)
      if (e.type === 'product.created')
        productId.set(
          ds.products[productId.size]!.ref,
          (e.payload as { product: { id: string } }).product.id,
        );
    const perProduct = new Map<string, number>();
    for (const [line, l] of lots) {
      expect(s.stockByLot.get(lotIdOfLine.get(line)!) ?? 0, `lot ${line}`).toBe(l.qty);
      perProduct.set(l.product, (perProduct.get(l.product) ?? 0) + l.qty);
    }
    for (const [ref, qty] of perProduct)
      expect(s.stockByProduct.get(productId.get(ref)!) ?? 0, `product ${ref}`).toBe(qty);

    // audit has no blocking item
    const audit = await kilo.auditChain();
    expect(audit.items.filter((i) => i.severity === 'blocking')).toEqual([]);
    expect(audit.ok).toBe(true);

    // a second load is refused and writes nothing
    const before = (await store.all()).length;
    await expect(loadPilotDataset(kilo, ds, opts)).rejects.toMatchObject({
      code: 'store_not_empty',
    });
    expect((await store.all()).length).toBe(before);
  }, 600_000);
});

describe('loadPilotDataset guards', () => {
  it('refuses a store with business events', async () => {
    const { kilo, opts } = fresh();
    await kilo.createSupplier({ name: 'X' });
    const err = await loadPilotDataset(kilo, read('pilot_greengrocer.json'), opts).catch((e) => e);
    expect(err).toBeInstanceOf(KiloError);
    expect(err.code).toBe('store_not_empty');
  });
  it('refuses a base day that is not a Monday', async () => {
    const { kilo, opts } = fresh();
    await expect(
      loadPilotDataset(kilo, read('pilot_greengrocer.json'), {
        ...opts,
        baseDay: addDays(BASE_DAY, 1),
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
  });
  it('fails loudly on the first mismatch', async () => {
    const ds = read('pilot_greengrocer.json');
    const bad: PilotDataset = {
      ...ds,
      sales: ds.sales.map((t, i) =>
        i === 0 ? { ...t, expected_total_micros: t.expected_total_micros + 1 } : t,
      ),
    };
    const { kilo, opts } = fresh();
    const err = await loadPilotDataset(kilo, bad, opts).catch((e) => e);
    expect(err).toBeInstanceOf(PilotMismatchError);
    expect(err.ref).toBe(ds.sales[0]!.ref);
  }, 120_000);
});
