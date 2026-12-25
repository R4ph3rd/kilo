import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fromBase64Url, projectOrders, SimulatedSigner, type Verifier } from '@kilo/core';
import { addDays, parisDay } from './dates.js';
import { KiloError } from './errors.js';
import {
  loadPilotDataset,
  openingHoursText,
  PilotMismatchError,
  type PilotDataset,
} from './pilot-seed.js';
import { createQueries } from './queries.js';
import { KiloState } from './state.js';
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

/** K-PLT-140: the sample orders, their statuses and slots, and nothing personal in the log. */
async function expectOrders(
  ds: PilotDataset,
  kilo: ReturnType<typeof fresh>['kilo'],
  events: { type: string }[],
  baseDay: string,
) {
  const sample = ds.orders!;
  const state = await kilo.state();
  expect(state.settings.get('orders.settings')).toBe(JSON.stringify(sample.settings.value));
  const orders = projectOrders(state.orders);
  expect(orders.length).toBe(sample.samples.length);
  const hm = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
  });
  for (const s of sample.samples) {
    const o = orders.find((x) => x.number === s.number)!;
    expect(o.status, s.ref).toBe(s.status);
    expect(o.cancelledBy ?? null, s.ref).toBe(s.cancelled_by);
    expect(o.estimatedTotalMicros).toBe(s.estimated_total_micros);
    expect(hm.format(new Date(o.slot.start))).toBe(s.slot_start);
    expect(hm.format(new Date(o.slot.end))).toBe(s.slot_end);
    const day = parisDay(o.slot.start);
    const from = addDays(baseDay, s.slot_day);
    expect(day >= from && day <= addDays(from, 6), `${s.ref} ${day}`).toBe(true);
    const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
    const hours = sample.settings.value.openingHours[String(weekday)]!;
    expect(hours[0] <= s.slot_start && s.slot_end <= hours[1], `${s.ref} ${day}`).toBe(true);
  }
  const text = JSON.stringify(events.filter((e) => e.type.startsWith('order.')));
  for (const s of sample.samples) {
    expect(text).not.toContain(s.customer.display_name);
    expect(text).not.toContain(s.customer.phone);
  }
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
    const { kilo, store, opts, ctl } = fresh();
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

    expect(r.orders).toBe(ds.orders!.samples.length);
    await expectOrders(ds, kilo, events, BASE_DAY);

    // audit has no blocking item
    const audit = await kilo.auditChain();
    expect(audit.items.filter((i) => i.severity === 'blocking')).toEqual([]);
    expect(audit.ok).toBe(true);

    // storefront events (K-PLT-117): every dataset entry is mapped, the projection is consistent
    const sf = ds.storefront!;
    expect(r.storefront).toEqual({
      products: sf.products.length,
      banners: sf.banners.length,
      offers: sf.offers.length,
      pickup: true,
    });
    expect(events.filter((e) => e.type === 'storefront.product_set').length).toBe(
      sf.products.length,
    );
    expect(events.filter((e) => e.type === 'storefront.banner_set').length).toBe(sf.banners.length);
    expect(events.filter((e) => e.type === 'storefront.offer_set').length).toBe(sf.offers.length);
    expect(events.filter((e) => e.type === 'storefront.pickup_set').length).toBe(1);
    const published = sf.products.filter((p) => p.online);
    const q = createQueries(s);
    const online = q.storefrontProducts();
    expect(online.filter((o) => o.settings.published).length).toBe(published.length);
    expect(online.filter((o) => o.settings.featured).length).toBe(
      sf.products.filter((p) => p.featured).length,
    );
    const view = q.storefront(ctl.now);
    expect(view.store.name).toBe(sf.pickup.store_name);
    expect(view.store.hours).toBe(openingHoursText(sf.pickup.opening_hours));
    expect(view.store.pickupInfo).toBe(sf.pickup.instructions);
    expect(view.products.length).toBeGreaterThan(0);
    expect(view.products.length).toBeLessThanOrEqual(published.length);
    // banners and offers are dated from offsets relative to the base day (Paris)
    const bannerEvents = events.filter((e) => e.type === 'storefront.banner_set');
    const first = bannerEvents[0]!.payload as { banner: { startsAt: string; endsAt: string } };
    const b0 = sf.banners[0]!;
    expect(parisDay(first.banner.startsAt)).toBe(addDays(BASE_DAY, b0.start_offset_days));
    expect(parisDay(first.banner.endsAt)).toBe(addDays(BASE_DAY, b0.end_offset_days + 1));

    // a second load is refused and writes nothing
    const before = (await store.all()).length;
    await expect(loadPilotDataset(kilo, ds, opts)).rejects.toMatchObject({
      code: 'store_not_empty',
    });
    expect((await store.all()).length).toBe(before);
  }, 600_000);
});

describe('openingHoursText', () => {
  it('groups consecutive days with equal hours and names closed days', () => {
    expect(
      openingHoursText({
        '0': ['14:00', '19:00'],
        '1': ['09:30', '19:30'],
        '2': ['09:30', '19:30'],
        '3': ['09:30', '19:30'],
        '4': ['09:30', '19:30'],
        '5': ['09:30', '19:30'],
        '6': null,
      }),
    ).toBe('Lun 14h-19h, Mar-Sam 9h30-19h30, Dim fermé');
  });
});

describe('loadPilotDataset guards', () => {
  it('refuses a store with business events', async () => {
    const { kilo, opts } = fresh();
    await kilo.createSupplier({ name: 'X' });
    const err = await loadPilotDataset(kilo, read('pilot_greengrocer.json'), opts).catch((e) => e);
    expect(err).toBeInstanceOf(KiloError);
    expect(err.code).toBe('store_not_empty');
  });
  it('refuses a malformed base day', async () => {
    const { kilo, opts } = fresh();
    await expect(
      loadPilotDataset(kilo, read('pilot_greengrocer.json'), { ...opts, baseDay: '23/11/2026' }),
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

// K-PLT-095: offset 0 is today (any weekday), nothing in the future, day 0 open, grid computed.
describe.each([
  ['Wednesday 10:00 Paris', '2026-12-16T09:00:00.000Z', '2026-12-16'],
  ['Monday 08:00 Paris', '2026-12-14T07:00:00.000Z', '2026-12-14'],
])('loadPilotDataset on a %s', (_label, nowIso, today) => {
  it.each([['pilot_bulk.json'], ['pilot_greengrocer.json']])(
    '%s lands on today',
    async (file) => {
      const ds = read(file);
      const { kilo, store, opts } = fresh();
      const r = await loadPilotDataset(kilo, ds, { setClock: opts.setClock, store, now: nowIso });
      const events = await store.all();
      // nothing dated after now, the log never goes backwards
      for (const e of events) expect(e.at <= nowIso, `${e.type} ${e.at}`).toBe(true);
      for (let i = 1; i < events.length; i++) expect(events[i]!.at >= events[i - 1]!.at).toBe(true);

      const state = KiloState.rebuild(events);
      const q = createQueries(state);
      // today's tickets are listed and not closed
      const day0 = ds.sales.filter((t) => t.day === 0).length;
      expect(day0).toBeGreaterThan(0);
      expect(q.salesOfDay(today).length).toBe(day0);
      expect([...state.closures.values()].some((c) => JSON.stringify(c).includes(today))).toBe(
        false,
      );
      expect(r.closures).toBe(ds.closes.length);
      await expectOrders(ds, kilo, events, today);
      // 2 refunds, one on today's ticket
      const day0Refunds = ds.refunds.filter((x) => x.day === 0);
      expect(day0Refunds.length).toBe(2);
      expect(r.refunds).toBe(ds.refunds.length);
      let refundsToday = 0;
      for (const [k, l] of state.refundsByDay)
        if (k.endsWith(`|${today}`)) refundsToday += l.length;
      expect(refundsToday).toBe(2);
      // price reviews waiting
      expect(q.pendingProposals().length).toBe(
        (ds as unknown as { pending_price_reviews: unknown[] }).pending_price_reviews.length,
      );
      expect(r.pendingPriceReviews).toBeGreaterThanOrEqual(q.pendingProposals().length);
      // dynamic grid: tiles, in stock (invariant 8)
      const grid = state.gridState.current!;
      expect(grid.payload.trigger).toBe('opening');
      expect(grid.payload.tiles.length).toBeGreaterThan(0);
      expect(r.gridTiles).toBe(grid.payload.tiles.length);
      for (const t of grid.payload.tiles)
        expect(state.stockByProduct.get(t.productId) ?? 0, t.productId).toBeGreaterThan(0);
      expect(parisDay(grid.at)).toBe(today);
    },
    600_000,
  );
});

describe.each([['pilot_bulk.json'], ['pilot_greengrocer.json']])(
  'K-POS-034 trial data is not empty: %s',
  (file) => {
    it('has filled bins, a price for every product and open price proposals', async () => {
      const ds = read(file);
      const { kilo, opts } = fresh();
      await loadPilotDataset(kilo, ds, opts);
      const s = await kilo.state();
      const q = createQueries(s, {
        deviceId: 'local',
        now: () => opts.store && new Date(Date.parse('2026-11-23T12:00:00Z')).toISOString(),
      });
      const filled = [...s.containers.values()].filter((c) => c.currentLotId !== undefined);
      expect(filled.length).toBeGreaterThan(0);
      const withoutPrice = [...s.products.values()].filter((p) => !q.priceOf(p.id));
      expect(withoutPrice.map((p) => p.name)).toEqual([]);
      expect(q.pendingProposals().length).toBeGreaterThan(0);
    }, 600_000);
  },
);
