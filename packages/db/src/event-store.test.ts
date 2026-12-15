import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { GENESIS_HASH, type EventDraft, type KiloEvent } from '@kilo/core';
import {
  IndexedDbEventStore,
  MemoryEventStore,
  openKiloDb,
  project,
  StockProjection,
  type EventStore,
  type EventStoreConfig,
} from './index';

const drawer = (n = 0): EventDraft => ({
  type: 'cash.drawer_opened',
  actor: `u${n}`,
  payload: { reason: 'manual' },
});
const stock = (lotId: string, quantity: number): EventDraft => ({
  type: 'stock.moved',
  actor: 'u',
  payload: { lotId, productId: 'p', quantity: quantity as never, reason: 'reception', refId: null },
});

let dbCounter = 0;
const cfg = (deviceId = 'dev-A'): EventStoreConfig => ({ storeId: 's1', deviceId });

type Factory = (c: EventStoreConfig) => Promise<EventStore>;
const factories: [string, Factory][] = [
  ['memory', async (c) => new MemoryEventStore(c)],
  ['indexeddb', async (c) => new IndexedDbEventStore(await openKiloDb(`db-${dbCounter++}`), c)],
];

describe.each(factories)('EventStore (%s)', (_name, make) => {
  it('assigns seq, genesis link and chains hashes', async () => {
    const s = await make(cfg());
    const e1 = await s.append(drawer());
    const e2 = await s.append(drawer());
    expect([e1.seq, e2.seq]).toEqual([1, 2]);
    expect(e1.prevHash).toBe(GENESIS_HASH);
    expect(e2.prevHash).toBe(e1.hash);
    expect(await s.head()).toEqual({ seq: 2, hash: e2.hash });
    expect((await s.byType('cash.drawer_opened')).length).toBe(2);
    expect((await s.byType('day.closed')).length).toBe(0);
    expect((await s.since(1)).events.map((e) => e.seq)).toEqual([2]);
  });

  it('verifies a chain of 1000 events', async () => {
    const s = await make(cfg());
    await s.appendMany(Array.from({ length: 1000 }, (_, i) => drawer(i)));
    expect((await s.all()).length).toBe(1000);
    expect(await s.verify()).toEqual({ ok: true });
  }, 60_000);

  it('never forks under concurrent appends', async () => {
    const s = await make(cfg());
    await Promise.all(Array.from({ length: 50 }, (_, i) => s.append(drawer(i))));
    const all = await s.all();
    expect(all.map((e) => e.seq)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(await s.verify()).toEqual({ ok: true });
  });

  it('has no update or delete methods (invariants 1, 10)', async () => {
    const s = await make(cfg());
    const names = new Set<string>();
    for (let o: object | null = s; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) {
      Object.getOwnPropertyNames(o).forEach((n) => names.add(n));
    }
    for (const n of names)
      expect(n).not.toMatch(/update|delete|remove|clear|put|set|truncate|drop/i);
  });

  describe('importRemote', () => {
    async function remoteChain(n: number): Promise<KiloEvent[]> {
      const r = new MemoryEventStore({ storeId: 's1', deviceId: 'dev-B' });
      await r.appendMany(Array.from({ length: n }, (_, i) => drawer(i)));
      return r.all();
    }

    it('imports, ignores duplicates, tolerates delay and reordering', async () => {
      const s = await make(cfg());
      await s.append(drawer());
      const remote = await remoteChain(6);
      const shuffled = [remote[3]!, remote[1]!, remote[0]!];
      expect((await s.importRemote(shuffled)).imported).toBe(3);
      expect(await s.verify()).toEqual({ ok: true }); // gap at seq 3 tolerated while in transit
      const res = await s.importRemote([
        remote[0]!,
        remote[2]!,
        remote[5]!,
        remote[4]!,
        remote[3]!,
      ]);
      expect(res).toEqual({ imported: 3, duplicates: 2, rejected: [] });
      expect(await s.importRemote(remote)).toMatchObject({ imported: 0, duplicates: 6 });
      expect((await s.all()).length).toBe(7);
      expect(await s.verify()).toEqual({ ok: true });
      expect((await s.head()).seq).toBe(1); // local chain untouched
    });

    it('rejects tampered, foreign-store and conflicting events', async () => {
      const s = await make(cfg());
      const [e1] = await remoteChain(1);
      const tampered = { ...e1!, payload: { reason: 'sale' } } as KiloEvent;
      const foreign = { ...e1!, storeId: 'other' } as KiloEvent;
      const res = await s.importRemote([tampered, foreign]);
      expect(res.imported).toBe(0);
      expect(res.rejected.map((r) => r.reason)).toEqual(['hash mismatch', 'foreign store']);
      // same device+seq, different id, valid hash -> conflict
      const other = new MemoryEventStore({ storeId: 's1', deviceId: 'dev-B' });
      const f1 = await other.append(drawer(9));
      await s.importRemote([e1!]);
      expect((await s.importRemote([f1])).rejected[0]?.reason).toMatch(/conflicting/);
    });

    it('detects a broken remote link', async () => {
      const s = await make(cfg());
      const remote = await remoteChain(3);
      const other = new MemoryEventStore({ storeId: 's1', deviceId: 'dev-B' });
      await other.appendMany([drawer(7), drawer(8), drawer(9)]);
      const alt = await other.all();
      // seq 1 from chain X, seq 2 from chain Y: each hash valid, link invalid
      await s.importRemote([remote[0]!, alt[1]!]);
      const v = await s.verify();
      expect(v.ok).toBe(false);
    });
  });

  it('StockProjection sums stock.moved per lot', async () => {
    const s = await make(cfg());
    await s.appendMany([stock('L1', 5000), stock('L2', 100), stock('L1', -1250), drawer()]);
    expect(await project(s, StockProjection)).toEqual({ L1: 3750, L2: 100 });
  });
});

describe('tamper detection', () => {
  it('memory: payload change fails verify at that index', async () => {
    const s = new MemoryEventStore(cfg());
    await s.appendMany(Array.from({ length: 10 }, (_, i) => drawer(i)));
    const ev = s.memory.events[6]!;
    (ev.payload as { reason: string }).reason = 'sale';
    const v = await s.verify();
    expect(v).toMatchObject({ ok: false, brokenAt: 6 });
  });

  it('memory: removing an event breaks the chain', async () => {
    const s = new MemoryEventStore(cfg());
    await s.appendMany(Array.from({ length: 5 }, (_, i) => drawer(i)));
    s.memory.events.splice(2, 1);
    expect((await s.verify()).ok).toBe(false);
  });

  it('indexeddb: payload change fails verify at that index', async () => {
    const name = `tamper-${dbCounter++}`;
    const db = await openKiloDb(name);
    const s = new IndexedDbEventStore(db, cfg());
    await s.appendMany(Array.from({ length: 5 }, (_, i) => drawer(i)));
    const cursor = await db.transaction('events', 'readwrite').store.openCursor();
    let c = cursor;
    for (let i = 0; i < 3 && c; i++) c = await c.continue();
    const val = c!.value as KiloEvent;
    await c!.update({ ...val, actor: 'mallory' });
    expect(await s.verify()).toMatchObject({ ok: false, brokenAt: 3 });
  });
});
