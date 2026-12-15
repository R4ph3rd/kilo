import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import {
  GENESIS_HASH,
  hashEvent,
  type EventDraft,
  type KiloEvent,
  type UnhashedEvent,
} from '@kilo/core';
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
  it('since(cursor) returns only newer events, including imports, with a usable cursor', async () => {
    const local = await make(cfg('dev-A'));
    const remote = await make({ storeId: 's1', deviceId: 'dev-B' });
    await local.appendMany([drawer(1), drawer(2)]);
    const first = await local.since(0);
    expect(first.events).toHaveLength(2);
    expect((await local.since(first.cursor)).events).toEqual([]);
    await remote.appendMany([drawer(3), drawer(4), drawer(5)]);
    await local.importRemote(await remote.all());
    await local.append(drawer(6));
    const next = await local.since(first.cursor);
    expect(next.events.map((e) => e.actor)).toEqual(['u3', 'u4', 'u5', 'u6']);
    expect(next.cursor).toBe(6);
  });

  it('ownAfter returns the own chain after a seq and nothing foreign', async () => {
    const local = await make(cfg('dev-A'));
    const remote = await make({ storeId: 's1', deviceId: 'dev-B' });
    await local.appendMany([drawer(1), drawer(2), drawer(3)]);
    await remote.append(drawer(4));
    await local.importRemote(await remote.all());
    expect((await local.ownAfter(1)).map((e) => e.seq)).toEqual([2, 3]);
    expect(await local.ownAfter(3)).toEqual([]);
  });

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

    async function expectHealthy(s: EventStore, localSeq: number) {
      expect(await s.verify()).toEqual({ ok: true });
      const next = await s.append(drawer(99));
      expect(next.seq).toBe(localSeq + 1);
      expect(await s.verify()).toEqual({ ok: true });
    }

    it('F1: rejects events claiming the local device and stays verifiable', async () => {
      const s = await make(cfg());
      await s.append(drawer());
      const other = new MemoryEventStore(cfg());
      await other.appendMany([drawer(1), drawer(2), drawer(3)]);
      const res = await s.importRemote((await other.all()).slice(1));
      expect(res.imported).toBe(0);
      expect(res.rejected).toHaveLength(2);
      expect(res.rejected[0]?.reason).toMatch(/local device/);
      expect((await s.all()).length).toBe(1);
      await expectHealthy(s, 1);
    });

    it('F1: rejects a remote event whose prevHash contradicts the stored predecessor', async () => {
      const s = await make(cfg());
      const remote = await remoteChain(3);
      const other = new MemoryEventStore({ storeId: 's1', deviceId: 'dev-B' });
      await other.appendMany([drawer(7), drawer(8), drawer(9)]);
      const alt = await other.all();
      const res = await s.importRemote([remote[0]!, alt[1]!]);
      expect(res.imported).toBe(1);
      expect(res.rejected[0]?.reason).toMatch(/predecessor/);
      await expectHealthy(s, 0);
    });

    it('F1: rejects a remote event whose hash contradicts the stored successor', async () => {
      const s = await make(cfg());
      const remote = await remoteChain(3);
      const other = new MemoryEventStore({ storeId: 's1', deviceId: 'dev-B' });
      await other.appendMany([drawer(7), drawer(8), drawer(9)]);
      const alt = await other.all();
      const res = await s.importRemote([remote[1]!, alt[0]!]);
      expect(res.imported).toBe(1);
      expect(res.rejected[0]?.reason).toMatch(/successor/);
      await expectHealthy(s, 0);
    });

    it('F1/F7: rejects a correctly re-hashed first event that does not link to genesis', async () => {
      const s = await make(cfg());
      const [e] = await remoteChain(1);
      const { hash: _h, prevHash: _p, ...rest } = e!;
      void _h;
      void _p;
      const prevHash = 'a'.repeat(64);
      const hash = await hashEvent(prevHash, rest as UnhashedEvent);
      const res = await s.importRemote([{ ...rest, prevHash, hash } as KiloEvent]);
      expect(res.imported).toBe(0);
      expect(res.rejected).toHaveLength(1);
      expect(res.rejected[0]?.reason).toMatch(/genesis/);
      await expectHealthy(s, 0);
    });

    it('F3: own events echoed back are duplicates, altered ones are rejected', async () => {
      const s = await make(cfg());
      const own = [await s.append(drawer(1)), await s.append(drawer(2))];
      expect(await s.importRemote(own)).toEqual({ imported: 0, duplicates: 2, rejected: [] });
      const forged = { ...own[0]!, actor: 'mallory' } as KiloEvent;
      const res = await s.importRemote([forged]);
      expect(res.duplicates).toBe(0);
      expect(res.rejected).toHaveLength(1);
      await expectHealthy(s, 2);
    });

    it('F3: a different event reusing a stored id is rejected, not a duplicate', async () => {
      const s = await make(cfg());
      const [e] = await remoteChain(1);
      await s.importRemote([e!]);
      const other = new MemoryEventStore({ storeId: 's1', deviceId: 'dev-C' });
      const o = await other.append(drawer(5));
      const { hash: _h, ...rest } = { ...o, id: e!.id };
      void _h;
      const hash = await hashEvent(rest.prevHash, rest as UnhashedEvent);
      const res = await s.importRemote([{ ...rest, hash } as KiloEvent]);
      expect(res.duplicates).toBe(0);
      expect(res.imported).toBe(0);
      expect(res.rejected[0]?.reason).toBe('id reused with different content');
      expect((await s.all()).length).toBe(1);
    });

    it('F2: rejects malformed events', async () => {
      const s = await make(cfg());
      const [e] = await remoteChain(1);
      const base = e as unknown as Record<string, unknown>;
      const bad = [
        { ...base, seq: 1.5 },
        { ...base, seq: 0 },
        { ...base, seq: '1' },
        { ...base, at: 'yesterday' },
        { ...base, at: 5 },
        { ...base, type: 'nope.created' },
        { ...base, type: '__proto__' },
        { ...base, payload: 'not-an-object' },
        { ...base, payload: null },
        { ...base, payload: [] },
        { ...base, hash: 'XYZ' },
        { ...base, prevHash: 'A'.repeat(64) },
        { ...base, id: 5 },
        { ...base, deviceId: '' },
        { ...base, actor: undefined },
        null,
        'str',
      ] as unknown as KiloEvent[];
      const res = await s.importRemote(bad);
      expect(res.imported).toBe(0);
      expect(res.rejected).toHaveLength(bad.length);
      for (const r of res.rejected) expect(r.reason).toMatch(/malformed/);
      expect((await s.all()).length).toBe(0);
      await expectHealthy(s, 0);
    });

    it('F2: rejects a validly re-hashed event with non-integer seq', async () => {
      const s = await make(cfg());
      const [e] = await remoteChain(1);
      const { hash: _h, prevHash, ...rest } = e!;
      void _h;
      const un = { ...rest, seq: 1.5 };
      const hash = await hashEvent(prevHash, un as UnhashedEvent);
      const res = await s.importRemote([{ ...un, prevHash, hash } as KiloEvent]);
      expect(res.imported).toBe(0);
      expect(res.rejected[0]?.reason).toMatch(/seq/);
    });

    it('F11: callers cannot mutate stored events', async () => {
      const s = await make(cfg());
      const ret = await s.append(drawer());
      (ret.payload as { reason: string }).reason = 'sale';
      (await s.all())[0]!.actor = 'mallory';
      (await s.byType('cash.drawer_opened'))[0]!.actor = 'mallory';
      (await s.since(0)).events[0]!.actor = 'mallory';
      const remote = await remoteChain(1);
      await s.importRemote(remote);
      remote[0]!.actor = 'mallory';
      expect(await s.verify()).toEqual({ ok: true });
      expect((await s.all())[0]!.payload).toEqual({ reason: 'manual' });
    });
  });

  it('StockProjection sums stock.moved per lot', async () => {
    const s = await make(cfg());
    await s.appendMany([stock('L1', 5000), stock('L2', 100), stock('L1', -1250), drawer()]);
    expect(await project(s, StockProjection)).toEqual({ L1: 3750, L2: 100 });
  });
});

describe.each(factories)('EventStore subscribe (%s)', (_name, make) => {
  it('notifies after append, appendMany and effective imports only', async () => {
    const s = await make(cfg());
    const seen: unknown[] = [];
    const off = s.subscribe((c) => seen.push(c));
    await s.append(drawer());
    await s.appendMany([drawer(1), drawer(2)]);
    const r = new MemoryEventStore({ storeId: 's1', deviceId: 'dev-B' });
    await r.appendMany([drawer(3), drawer(4)]);
    const remote = await r.all();
    await s.importRemote(remote);
    await s.importRemote(remote); // all duplicates: no notification
    await s.importRemote([{ ...remote[0]!, storeId: 'x' } as KiloEvent]); // rejected
    expect(seen).toEqual([
      { kind: 'append', count: 1 },
      { kind: 'append', count: 2 },
      { kind: 'import', count: 2 },
    ]);
    off();
    await s.append(drawer(5));
    expect(seen).toHaveLength(3);
  });

  it('listener errors never break writes', async () => {
    const s = await make(cfg());
    const ok: unknown[] = [];
    s.subscribe(() => {
      throw new Error('boom');
    });
    s.subscribe(async () => {
      throw new Error('async boom');
    });
    s.subscribe((c) => ok.push(c));
    const e = await s.append(drawer());
    expect(e.seq).toBe(1);
    expect(ok).toHaveLength(1);
    expect(await s.verify()).toEqual({ ok: true });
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

describe('IndexedDB v1 to v2 upgrade on a populated database', () => {
  it('keeps the 50 events and the chain, adds meta, and continues at seq 51', async () => {
    const name = `upgrade-${dbCounter++}`;
    const v1 = await openDB(name, 1, {
      upgrade(db) {
        const store = db.createObjectStore('events', { autoIncrement: true });
        store.createIndex('id', 'id', { unique: true });
        store.createIndex('device_seq', ['deviceId', 'seq'], { unique: true });
      },
    });
    let prev = GENESIS_HASH;
    const ids: string[] = [];
    for (let seq = 1; seq <= 50; seq++) {
      const unhashed = {
        id: `v1-${seq}`,
        storeId: 's1',
        deviceId: 'dev-A',
        seq,
        at: '2026-01-01T00:00:00.000Z',
        actor: 'u',
        type: 'cash.drawer_opened',
        payload: { reason: 'manual' },
      } as UnhashedEvent;
      const hash = await hashEvent(prev, unhashed);
      await v1.add('events', { ...unhashed, prevHash: prev, hash });
      ids.push(unhashed.id);
      prev = hash;
    }
    v1.close();

    const db = await openKiloDb(name); // v2 upgrade runs here
    expect(db.objectStoreNames.contains('meta')).toBe(true);
    const s = new IndexedDbEventStore(db, cfg());
    expect((await s.all()).map((e) => e.id)).toEqual(ids);
    expect(await s.verify()).toEqual({ ok: true });
    expect(await s.head()).toMatchObject({ seq: 50, hash: prev });
    await s.saveMeta('k', 'v');
    expect(await s.getMeta('k')).toBe('v');
    const next = await s.append(drawer());
    expect(next).toMatchObject({ seq: 51, prevHash: prev });
    expect(await s.verify()).toEqual({ ok: true });
    expect((await s.since(50)).events.map((e) => e.seq)).toEqual([51]);
    // the upgrade preserved the unique indexes
    expect((await s.ownAfter(48)).map((e) => e.seq)).toEqual([49, 50, 51]);
  });
});

describe('meta', () => {
  it('stores device-local metadata outside the event log', async () => {
    const store = new MemoryEventStore({ storeId: 'S', deviceId: 'D' });
    expect(await store.getMeta('k')).toBeUndefined();
    await store.saveMeta('k', 'v');
    expect(await store.getMeta('k')).toBe('v');
    expect(await store.all()).toEqual([]);
  });

  it('persists metadata in IndexedDB across reopen', async () => {
    const name = `meta-${dbCounter++}`;
    const cfg2 = { storeId: 'S', deviceId: 'D' };
    const first = new IndexedDbEventStore(await openKiloDb(name), cfg2);
    await first.saveMeta('sync.pushedSeq', '7');
    const second = new IndexedDbEventStore(await openKiloDb(name), cfg2);
    expect(await second.getMeta('sync.pushedSeq')).toBe('7');
  });
});
