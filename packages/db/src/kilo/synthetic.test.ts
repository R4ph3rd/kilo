import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo } from './commands.js';
import { createQueries } from './queries.js';
import { KiloState } from './state.js';
import { loadSynthetic, type SyntheticFile } from './synthetic.js';

const root = new URL('../../../../analytics/', import.meta.url);
const month = new URL('fixtures/store_month_bulk.json', root);
const yearPath = new URL('out/store_year_bulk.jsonl.gz', root);

async function load(data: SyntheticFile) {
  const store = new MemoryEventStore({ storeId: 'S', deviceId: 'D' });
  await loadSynthetic(store, data);
  return store;
}

function busiestLot(data: SyntheticFile): string {
  const n = new Map<string, number>();
  for (const r of data.events)
    if (r[0] === 'sale') n.set(r[5] as string, (n.get(r[5] as string) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]![0];
}

describe('synthetic month (30 days, bulk)', () => {
  const data = JSON.parse(readFileSync(month, 'utf8')) as SyntheticFile;

  it('traceLot answers in under 1 s and agrees with the raw rows', async () => {
    const store = await load(data);
    const kilo = createKilo({ store, clock: () => '2026-01-31T00:00:00Z', actor: 'u' });
    await kilo.state(); // projection build is not part of the lookup budget
    const lot = busiestLot(data);
    const t0 = performance.now();
    const trace = await kilo.queries.traceLot(lot);
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(1000);
    const rows = data.events.filter((r) => r[0] === 'sale' && r[5] === lot);
    expect(trace!.sales).toHaveLength(rows.length);
    expect(trace!.totals.sold).toBe(rows.reduce((n, r) => n + (r[4] as number), 0));
    expect(trace!.remaining).toBe(trace!.totals.received - trace!.totals.sold);
    expect(trace!.fills.length).toBeGreaterThan(0);
  }, 30_000);

  it('traceSale resolves lots for a product and day', async () => {
    const store = await load(data);
    const q = createQueries(KiloState.rebuild(await store.all()));
    const sale = data.events.find((r) => r[0] === 'sale')!;
    const t = q.traceSale(sale[3] as string, sale[1] as string);
    expect(t.lots.map((l) => l.lotId)).toContain(sale[5]);
    expect(t.lots[0]!.supplierName).toMatch(/^Fournisseur S/);
  }, 30_000);

  it('incremental projection equals a rebuild on the full month', async () => {
    const store = await load(data);
    const events = await store.all();
    const inc = new KiloState();
    for (const e of events) inc.apply(e);
    expect(JSON.stringify(inc.toJSON())).toBe(JSON.stringify(KiloState.rebuild(events).toJSON()));
    expect(await store.verify()).toEqual({ ok: true });
  }, 30_000);
});

describe('synthetic year (bulk)', () => {
  if (!existsSync(yearPath)) {
    it.skip('analytics/out/store_year_bulk.jsonl.gz absent: run `uv run python -m kilo_analytics.synthetic store-year --kind bulk --out out/store_year_bulk.jsonl.gz` in analytics/', () => {});
    return;
  }
  it('traceLot answers in under 30 s', async () => {
    const lines = gunzipSync(readFileSync(yearPath)).toString('utf8').split('\n').filter(Boolean);
    const meta = JSON.parse(lines[0]!) as { meta?: SyntheticFile['meta'] } & SyntheticFile['meta'];
    const data: SyntheticFile = {
      meta: meta.meta ?? meta,
      events: lines.slice(1).map((l) => JSON.parse(l)),
    };
    const store = await load(data);
    const kilo = createKilo({ store, clock: () => '2026-12-31T00:00:00Z', actor: 'u' });
    await kilo.state();
    const t0 = performance.now();
    const trace = await kilo.queries.traceLot(busiestLot(data));
    expect(performance.now() - t0).toBeLessThan(30_000);
    expect(trace!.sales.length).toBeGreaterThan(0);
  }, 300_000);
});
