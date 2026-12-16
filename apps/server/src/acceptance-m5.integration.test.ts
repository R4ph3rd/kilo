// K-PLT-061: cross-cutting acceptance criteria AC1, AC3 and AC5 at data and server level
// (AC2 is in packages/db, AC4 in packages/core). Runs on memory, and on PostgreSQL when
// KILO_TEST_DATABASE_URL is set. Registers sign with the simulator (as the pilot loader test does).
import { describe, expect, it } from 'vitest';
import {
  auditEvents,
  canonicalJson,
  GENESIS_HASH,
  hashEvent,
  type AuditItem,
  type KiloEvent,
  type UnhashedEvent,
} from '@kilo/core';
import {
  InProcessTransport,
  KiloState,
  SyncEngine,
  type PullResult,
  type PushResult,
  type SyncTransport,
} from '../../../packages/db/src/index';
import {
  loadPilotRegister,
  makeRegister,
  simVerifier,
  type Register,
} from '../../../packages/db/src/kilo/acceptance-m5.support';
import { buildApp } from './app';
import { snapshotPostgres } from './backup';
import { parseBackup, restoreMemory, serializeBackup, snapshotMemory } from './backup-format';
import { DeviceTokens } from './auth';
import { auditRestored, restorePostgres } from './restore';
import { describeRepos, newPostgresRepository, newRepo, TEST_DATABASE_URL } from './test-support';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository';

const STORE = 'S';
const ADMIN = { authorization: 'Bearer adm' };
const blocking = (items: AuditItem[]) => items.filter((i) => i.severity === 'blocking');
const auditOpts = { makeVerifier: simVerifier };
const T = 600_000;

class Net implements SyncTransport {
  online = true;
  constructor(private readonly inner: SyncTransport) {}
  private check() {
    if (!this.online) throw Object.assign(new Error('network down'), { status: 0 });
  }
  async push(s: string, d: string, events: KiloEvent[]): Promise<PushResult> {
    this.check();
    return this.inner.push(s, d, events);
  }
  async pull(s: string, after: number, limit: number): Promise<PullResult> {
    this.check();
    return this.inner.pull(s, after, limit);
  }
}

function engineFor(reg: Register, deviceId: string, transport: SyncTransport): SyncEngine {
  return new SyncEngine({
    store: reg.store,
    transport,
    storeId: STORE,
    deviceId,
    intervalMs: 1000,
    batchSize: 200,
  });
}

/** Syncs until nothing is pending and the pull is exhausted. */
async function drain(engine: SyncEngine): Promise<void> {
  for (let i = 0; i < 100; i++) {
    const s = await engine.syncNow();
    if (s.state === 'synced' && s.pending === 0) return;
    if (s.state === 'offline') throw new Error('still offline');
  }
  throw new Error('sync did not converge');
}

async function serverEvents(repo: ServerEventRepository): Promise<KiloEvent[]> {
  const out: KiloEvent[] = [];
  let after = 0;
  for (;;) {
    const p = await repo.page(STORE, after, 5000);
    for (const i of p.items) {
      out.push(i.event);
      after = i.serverSeq;
    }
    if (!p.more) return out;
  }
}

const sortedObj = (m: Map<string, unknown>) =>
  canonicalJson([...m].sort((a, b) => a[0].localeCompare(b[0])));

/** Comparable projections: catalog, stock, lots, prices, closures, ticket count. */
function projections(events: KiloEvent[]) {
  const s = KiloState.rebuild(events);
  return {
    products: sortedObj(s.products),
    lots: sortedObj(s.lots),
    stockByLot: sortedObj(s.stockByLot),
    stockByProduct: sortedObj(s.stockByProduct),
    snapshots: sortedObj(s.snapshots),
    closures: sortedObj(s.closures),
    sales: s.salesById.size,
  };
}

async function pairDevice(app: ReturnType<typeof buildApp>, deviceId: string): Promise<string> {
  const code = (
    await app.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      headers: ADMIN,
      payload: { storeId: STORE, deviceId },
    })
  ).json() as { code: string };
  const res = await app.inject({ method: 'POST', url: '/pair', payload: { code: code.code } });
  expect(res.statusCode).toBe(200);
  return (res.json() as { token: string }).token;
}

/* ------------------------------------------------------------------ AC1 */

describeRepos('M5 acceptance AC1', () => {
  it(
    'AC1 four-hour network cut: two registers sell offline, nothing lost, nothing duplicated',
    async () => {
      const t0 = Date.now();
      const repo = await newRepo();
      const app = buildApp({
        repository: repo,
        tokens: new DeviceTokens({
          tokA: { storeId: STORE, deviceId: 'A' },
          tokB: { storeId: STORE, deviceId: 'B' },
        }),
      });
      const a = await loadPilotRegister('pilot_bulk.json', 'A');
      const netA = new Net(new InProcessTransport(app, 'tokA'));
      const engineA = engineFor(a, 'A', netA);
      await drain(engineA);

      const b = makeRegister('B');
      const netB = new Net(new InProcessTransport(app, 'tokB'));
      const engineB = engineFor(b, 'B', netB);
      await drain(engineB);
      const base = (await a.store.all()).length;
      expect((await b.store.all()).length).toBe(base);
      const soldBefore = a.ds.sales.length;

      // what can be sold: the best stocked products with a current price
      const state = await a.kilo.state();
      const stocked = [...state.products.values()]
        .filter((p) => (state.stockByProduct.get(p.id) ?? 0) > 20_000)
        .filter((p) => state.currentSnapshot(p.id, '2026-11-23T07:00:00.000Z') !== null)
        .sort(
          (x, y) => (state.stockByProduct.get(y.id) ?? 0) - (state.stockByProduct.get(x.id) ?? 0),
        );
      const pieces = stocked.filter((p) => p.saleUnit === 'piece').slice(0, 6);
      const weighed = stocked.filter((p) => p.saleUnit === 'kg').slice(0, 6);
      expect(pieces.length + weighed.length).toBeGreaterThan(3);

      // the network is cut: 160 tickets between two registers over 4 h (91 s apart)
      netA.online = false;
      netB.online = false;
      const cutAt = Date.parse('2026-11-23T07:00:00.000Z'); // 08:00 Paris, day 0
      const tickets = 160;
      const times: number[] = [];
      const registers = [a, b];
      for (let i = 0; i < tickets; i++) {
        const at = cutAt + (i + 1) * 91_000;
        times.push(at);
        const r = registers[i % 2]!;
        r.clock.now = new Date(at).toISOString();
        const lines: Parameters<typeof r.kilo.completeSale>[0]['lines'] = [];
        if (pieces.length)
          lines.push({
            kind: 'unit',
            productId: pieces[i % pieces.length]!.id,
            quantityMilli: 1000 + (i % 3) * 1000,
          });
        if (weighed.length)
          lines.push({
            kind: 'weight',
            productId: weighed[i % weighed.length]!.id,
            grossGrams: 300 + i,
            tareGrams: 0,
          });
        await r.kilo.completeSale({
          lines,
          payments: [{ method: 'cash', amountMicros: 200_000_000 }],
        });
        if (i === 40) {
          // the engines keep failing during the cut
          expect((await engineA.syncNow()).state).toBe('offline');
          expect((await engineB.syncNow()).state).toBe('offline');
        }
      }
      expect(times.at(-1)! - times[0]!).toBeGreaterThanOrEqual(4 * 3_600_000 - 20 * 91_000);
      expect(times.at(-1)! - cutAt).toBeGreaterThanOrEqual(4 * 3_600_000 - 91_000);
      expect(await repo.head(STORE)).toBe(base); // the server saw none of it
      for (const r of registers) {
        r.clock.now = new Date(cutAt + 4 * 3_600_000 + 60_000).toISOString();
        await r.kilo.closeDay(0, 0);
      }

      // back after 4 h
      netA.online = true;
      netB.online = true;
      await drain(engineA);
      await drain(engineB);
      await drain(engineA);
      await drain(engineB);

      const onServer = await serverEvents(repo);
      const onA = await a.store.all();
      const onB = await b.store.all();
      expect(onServer.length).toBe(
        base +
          onA.filter((e) => e.deviceId === 'A').length -
          base +
          onB.filter((e) => e.deviceId === 'B').length,
      );
      // no duplicate event: unique ids and unique (device, seq)
      expect(new Set(onServer.map((e) => e.id)).size).toBe(onServer.length);
      expect(new Set(onServer.map((e) => `${e.deviceId}#${e.seq}`)).size).toBe(onServer.length);
      // everyone holds the same events
      const ids = (evs: KiloEvent[]) => evs.map((e) => e.id).sort();
      expect(ids(onA)).toEqual(ids(onServer));
      expect(ids(onB)).toEqual(ids(onServer));
      // zero lost sale: 160 new tickets, 80 per register
      for (const evs of [onServer, onA, onB]) {
        const s = KiloState.rebuild(evs);
        expect(s.salesById.size).toBe(soldBefore + tickets);
        const mine = (d: string) =>
          evs.filter((e) => e.deviceId === d && e.type === 'sale.completed').length;
        expect(mine('B')).toBe(tickets / 2);
        expect(mine('A')).toBe(soldBefore + tickets / 2);
      }
      // same stock and tickets everywhere
      expect(projections(onA)).toEqual(projections(onServer));
      expect(projections(onB)).toEqual(projections(onServer));
      // audit clean (chains, signatures, numbering, Z) and the server verify agrees
      for (const evs of [onServer, onA, onB])
        expect(blocking((await auditEvents(evs, auditOpts)).items)).toEqual([]);
      const report = (
        await app.inject({
          method: 'GET',
          url: `/v1/stores/${STORE}/verify`,
          headers: { authorization: 'Bearer tokA' },
        })
      ).json() as { ok: boolean };
      expect(report.ok).toBe(true);
      console.log(`[K-PLT-061] AC1: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    },
    T,
  );
});

/* ------------------------------------------------------------------ AC3 */

/** Recompute prevHash and hash of every device chain after a content change. */
async function rechain(events: KiloEvent[]): Promise<KiloEvent[]> {
  const prev = new Map<string, string>();
  const out: KiloEvent[] = [];
  for (const e of events) {
    const prevHash = prev.get(e.deviceId) ?? GENESIS_HASH;
    const { hash: _h, prevHash: _p, ...rest } = e;
    void _h;
    void _p;
    const hash = await hashEvent(prevHash, rest as UnhashedEvent);
    prev.set(e.deviceId, hash);
    out.push({ ...e, prevHash, hash } as KiloEvent);
  }
  return out;
}

// Chain and ingestion rules are repository independent (memory here); the PostgreSQL trigger is below.
describe('M5 acceptance AC3', () => {
  it(
    'AC3 immutability: tampered tickets and stock events are caught by the audit and refused by the server',
    async () => {
      const t0 = Date.now();
      const a = await loadPilotRegister('pilot_bulk.json', 'A');
      const original = await a.store.all();
      expect(blocking((await auditEvents(original, auditOpts)).items)).toEqual([]);

      const repo = new MemoryServerEventRepository();
      const app = buildApp({
        repository: repo,
        tokens: new DeviceTokens({ tokA: { storeId: STORE, deviceId: 'A' } }),
      });
      const transport = new InProcessTransport(app, 'tokA');
      await drain(engineFor(a, 'A', transport));
      const head = await repo.head(STORE);
      expect(head).toBe((await a.store.all()).length);

      // pick a mid-log ticket and a stock event
      const iSale =
        Math.floor(original.length / 2) +
        original
          .slice(Math.floor(original.length / 2))
          .findIndex((e) => e.type === 'sale.completed');
      const iStock = original.findIndex(
        (e, i) => i > original.length / 3 && e.type === 'stock.moved',
      );
      expect(iSale).toBeGreaterThan(0);
      expect(iStock).toBeGreaterThan(0);
      const mutate = (i: number, f: (e: KiloEvent) => void): KiloEvent[] => {
        const copy = structuredClone(original);
        f(copy[i]!);
        return copy;
      };
      type Obj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
      const variants: { name: string; events: KiloEvent[]; fix?: boolean }[] = [
        {
          name: 'ticket amount',
          events: mutate(iSale, (e) => ((e.payload as Obj).sale.totalMicros += 10_000)),
        },
        {
          name: 'ticket lot',
          events: mutate(
            iSale,
            (e) => ((e.payload as Obj).sale.lines[0].allocations[0].lotId = 'forged'),
          ),
        },
        {
          name: 'ticket timestamp',
          events: mutate(iSale, (e) => ((e as Obj).at = '2026-01-01T00:00:00.000Z')),
        },
        {
          name: 'stock quantity',
          events: mutate(iStock, (e) => ((e.payload as Obj).quantity += 1000)),
        },
        { name: 'stock lot', events: mutate(iStock, (e) => ((e.payload as Obj).lotId = 'forged')) },
        { name: 'deleted ticket', events: original.filter((_, k) => k !== iSale) },
        { name: 'deleted stock event', events: original.filter((_, k) => k !== iStock) },
        {
          name: 'two reordered events',
          events: (() => {
            const c = [...original];
            [c[iSale], c[iSale + 1]] = [c[iSale + 1]!, c[iSale]!];
            return c;
          })(),
        },
      ];
      // changed and re-hashed through the whole chain
      variants.push(
        {
          name: 'ticket amount, chain re-hashed',
          events: await rechain(
            mutate(iSale, (e) => ((e.payload as Obj).sale.totalMicros += 10_000)),
          ),
          fix: true,
        },
        {
          name: 'stock quantity, chain re-hashed',
          events: await rechain(mutate(iStock, (e) => ((e.payload as Obj).quantity += 1000))),
          fix: true,
        },
      );

      for (const v of variants) {
        const res = await auditEvents(v.events, auditOpts);
        expect(res.ok, `audit must fail: ${v.name}`).toBe(false);
        expect(blocking(res.items).length, `blocking item: ${v.name}`).toBeGreaterThan(0);
      }

      // the server refuses every altered batch (it already holds the originals) and stores nothing
      const sendOf = (evs: KiloEvent[]) => evs.filter((e) => e.deviceId === 'A');
      for (const v of variants.filter((x) => x.name !== 'two reordered events')) {
        const altered = v.name.startsWith('deleted')
          ? // a hole is not an alteration the server can see on its own: the audit and verify catch it
            null
          : sendOf(v.events);
        if (!altered) continue;
        const lo = Math.max(0, Math.min(iSale, iStock) - 2);
        const slice = altered.slice(lo, Math.max(iSale, iStock) + 3);
        await expect(
          transport.push(STORE, 'A', slice),
          `server must refuse: ${v.name}`,
        ).rejects.toThrow();
      }
      // a pure reorder keeps every event intact: the server stores nothing new and nothing changes
      const reordered = variants.find((x) => x.name === 'two reordered events')!;
      const pushed = await transport.push(STORE, 'A', reordered.events.slice(iSale - 2, iSale + 4));
      expect(pushed.accepted).toBe(0);
      expect(await serverEvents(repo)).toEqual(original);
      expect(await repo.head(STORE)).toBe(head);
      // the server-side chain verification stays green
      const verify = (
        await app.inject({
          method: 'GET',
          url: `/v1/stores/${STORE}/verify`,
          headers: { authorization: 'Bearer tokA' },
        })
      ).json() as { ok: boolean };
      expect(verify.ok).toBe(true);
      // a deleted event leaves a hole the server verification reports on a fresh server
      const holed = new MemoryServerEventRepository();
      const holedApp = buildApp({
        repository: holed,
        tokens: new DeviceTokens({ tokA: { storeId: STORE, deviceId: 'A' } }),
      });
      const holedTransport = new InProcessTransport(holedApp, 'tokA');
      const withHole = variants
        .find((x) => x.name === 'deleted ticket')!
        .events.filter((e) => e.deviceId === 'A');
      for (let i = 0; i < withHole.length; i += 500)
        await holedTransport.push(STORE, 'A', withHole.slice(i, i + 500));
      const holeReport = (
        await holedApp.inject({
          method: 'GET',
          url: `/v1/stores/${STORE}/verify`,
          headers: { authorization: 'Bearer tokA' },
        })
      ).json() as { devices: { gaps: unknown[] }[] };
      expect(holeReport.devices[0]!.gaps.length).toBeGreaterThan(0);
      console.log(`[K-PLT-061] AC3: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    },
    T,
  );
});

describe.skipIf(!TEST_DATABASE_URL)('M5 acceptance AC3 [postgres events table]', () => {
  it(
    'AC3 the events table refuses UPDATE and DELETE even for the application role',
    async () => {
      const repo = await newPostgresRepository();
      const a = await loadPilotRegister('pilot_greengrocer.json', 'A');
      const events = (await a.store.all()).slice(0, 300);
      await repo.addAll(STORE, events);
      const pool = repo.rawPool;
      await expect(pool.query("UPDATE events SET hash = 'x'")).rejects.toThrow(/append-only/);
      await expect(
        pool.query("UPDATE events SET event = '{}'::jsonb WHERE seq = 1"),
      ).rejects.toThrow(/append-only/);
      await expect(pool.query('DELETE FROM events WHERE seq = 1')).rejects.toThrow(/append-only/);
      await expect(pool.query('DELETE FROM events')).rejects.toThrow(/append-only/);
      expect(await repo.head(STORE)).toBe(300);
    },
    T,
  );
});

/* ------------------------------------------------------------------ AC5 */

async function ac5(kind: 'memory' | 'postgres') {
  const t0 = Date.now();
  const source: ServerEventRepository =
    kind === 'memory' ? new MemoryServerEventRepository() : await newPostgresRepository();
  const app = buildApp({ repository: source, adminToken: 'adm' });
  const tokA = await pairDevice(app, 'A');
  const a = await loadPilotRegister('pilot_bulk.json', 'A', { realSignature: true });
  await drain(engineFor(a, 'A', new InProcessTransport(app, tokA)));

  // backup (text format), restore into a fresh database
  const snap =
    kind === 'memory'
      ? await snapshotMemory(source as MemoryServerEventRepository)
      : await snapshotPostgres(
          (source as Awaited<ReturnType<typeof newPostgresRepository>>).rawPool,
        );
  const { manifest, snapshot } = parseBackup(serializeBackup(snap));
  const onA = await a.store.all();
  expect(manifest.counts.events).toBe(onA.length);
  let target: ServerEventRepository;
  if (kind === 'memory') {
    const repo = new MemoryServerEventRepository();
    await restoreMemory(repo, snapshot);
    target = repo;
  } else {
    const repo = await newPostgresRepository();
    await restorePostgres(repo.rawPool, snapshot);
    target = repo;
  }
  const audits = await auditRestored(target, snapshot);
  expect(audits.every((x) => x.ok)).toBe(true);

  // a brand-new workstation pairs on the restored server and pulls everything
  const restoredApp = buildApp({ repository: target, adminToken: 'adm' });
  const tokC = await pairDevice(restoredApp, 'C');
  const c = makeRegister('C');
  await drain(engineFor(c, 'C', new InProcessTransport(restoredApp, tokC)));
  const onC = await c.store.all();

  expect(onC.map((e) => e.id).sort()).toEqual(onA.map((e) => e.id).sort());
  const pa = projections(onA);
  const pc = projections(onC);
  expect(pc).toEqual(pa); // products, lots, stock per lot and per product, prices, closures, tickets
  expect(pc.sales).toBe(a.ds.sales.length);
  expect(KiloState.rebuild(onC).closures.size).toBe(a.ds.closes.length);

  // last 10 tickets, as the register shows them
  const lastIds = onA
    .filter((e) => e.type === 'sale.completed')
    .slice(-10)
    .map((e) => (e.payload as { sale: { id: string } }).sale.id);
  expect(lastIds).toHaveLength(10);
  for (const id of lastIds) {
    const fromA = await a.kilo.queries.ticket(id);
    const fromC = await c.kilo.queries.ticket(id);
    expect(fromA).not.toBeNull();
    expect(fromC).toEqual(fromA);
  }
  expect(blocking((await auditEvents(onC)).items)).toEqual([]); // real ECDSA signatures, default verifier
  console.log(`[K-PLT-061] AC5 ${kind}: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

describe('M5 acceptance AC5 [memory]', () => {
  it(
    'AC5 backup restored on a blank workstation shows the same stock, lots, prices, tickets and closures',
    async () => {
      await ac5('memory');
    },
    T,
  );
});
describe.skipIf(!TEST_DATABASE_URL)('M5 acceptance AC5 [postgres]', () => {
  it(
    'AC5 backup restored on a blank workstation shows the same stock, lots, prices, tickets and closures',
    async () => {
      await ac5('postgres');
    },
    T,
  );
});
