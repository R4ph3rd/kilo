import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it, vi } from 'vitest';
import { GENESIS_HASH, hashEvent, type KiloEvent, type UnhashedEvent } from '@kilo/core';
import { IndexedDbBackend, IndexedDbEventStore, openKiloDb } from './indexeddb-store.js';
import { createKilo } from './kilo/commands.js';
import { createUser, listUsers } from './users/users.js';
import { catalogueEvents } from './kilo/test-util.js';

// R2-2: reads cost O(new events), the user list uses the type index, the projection starts warm.

let n = 0;
const dbName = () => `inc-${n++}`;
const cfg = { storeId: 'S', deviceId: 'D' };

const fake = (i: number, type = 'cash.drawer_opened'): KiloEvent =>
  ({
    id: `e${i}`,
    storeId: 'S',
    deviceId: 'D',
    seq: i,
    at: '2026-01-01T00:00:00.000Z',
    actor: 'u',
    type,
    payload: { reason: 'manual' },
    prevHash: 'a'.repeat(64),
    hash: 'b'.repeat(64),
  }) as KiloEvent;

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Wrap a database so every store.openCursor(range) call is recorded. */
function watchCursors(db: any, opened: (IDBKeyRange | undefined)[]): any {
  const bindAll = (o: any, extra: Record<string, unknown>) =>
    new Proxy(o, {
      get(t, p) {
        if (typeof p === 'string' && p in extra) return extra[p];
        const v = Reflect.get(t, p);
        return typeof v === 'function' ? v.bind(t) : v;
      },
    });
  return bindAll(db, {
    transaction: (...args: any[]) => {
      const tx = db.transaction(...args);
      const store = tx.store;
      return bindAll(tx, {
        store: bindAll(store, {
          openCursor: (range?: IDBKeyRange) => (opened.push(range), store.openCursor(range)),
        }),
      });
    },
  });
}
/* eslint-enable @typescript-eslint/no-explicit-any */

describe('IndexedDbBackend.since', () => {
  it('reads only the new records (counted, not timed) and keeps a usable cursor', async () => {
    const db = await openKiloDb(dbName());
    const backend = new IndexedDbBackend(db);
    const N = 3000;
    for (let from = 1; from <= N; from += 500) {
      await backend.addMany(Array.from({ length: 500 }, (_, i) => fake(from + i)));
    }
    const first = await backend.since(0);
    expect(first.events).toHaveLength(N);
    await backend.addMany([fake(N + 1), fake(N + 2)]);

    // Observe the one cursor that since() opens: it must start after the cursor by key range
    // (a walk or advance(n) over earlier records would show up as an unbounded or absent range).
    const opened: (IDBKeyRange | undefined)[] = [];
    const watched = new IndexedDbBackend(watchCursors(db, opened));
    const next = await watched.since(first.cursor);
    expect(next.events.map((e) => e.seq)).toEqual([N + 1, N + 2]);
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatchObject({ lower: first.cursor, lowerOpen: true });
    expect(opened[0]!.upper).toBeUndefined();
    expect((await backend.since(next.cursor)).events).toEqual([]);
    expect((await backend.since(next.cursor)).cursor).toBe(next.cursor);
  }, 30_000);
});

describe('IndexedDB v2 to v3 upgrade on a populated database', () => {
  it('adds the type index and the projection store without touching the events', async () => {
    const name = dbName();
    const v2 = await openDB(name, 2, {
      upgrade(db) {
        const s = db.createObjectStore('events', { autoIncrement: true });
        s.createIndex('id', 'id', { unique: true });
        s.createIndex('device_seq', ['deviceId', 'seq'], { unique: true });
        db.createObjectStore('meta');
      },
    });
    let prev = GENESIS_HASH;
    const ids: string[] = [];
    for (let seq = 1; seq <= 40; seq++) {
      const unhashed = {
        ...fake(seq, seq % 4 === 0 ? 'user.created' : 'cash.drawer_opened'),
        prevHash: undefined,
        hash: undefined,
        payload:
          seq % 4 === 0
            ? { user: { id: `u${seq}`, name: `U${seq}`, role: 'cashier' }, credential: null }
            : { reason: 'manual' },
      } as unknown as UnhashedEvent;
      const hash = await hashEvent(prev, unhashed);
      await v2.add('events', { ...unhashed, prevHash: prev, hash });
      ids.push(unhashed.id);
      prev = hash;
    }
    v2.close();

    const db = await openKiloDb(name);
    expect(db.objectStoreNames.contains('projection')).toBe(true);
    expect(db.transaction('events').store.indexNames.contains('type')).toBe(true);
    const store = new IndexedDbEventStore(db, cfg);
    expect((await store.all()).map((e) => e.id)).toEqual(ids);
    expect(await store.verify()).toEqual({ ok: true });
    expect((await store.byType('user.created')).map((e) => e.seq)).toEqual([
      4, 8, 12, 16, 20, 24, 28, 32, 36, 40,
    ]);
    expect((await listUsers(store)).map((u) => u.id)).toHaveLength(10);
    expect((await store.since(0)).events).toHaveLength(40);
  }, 30_000);
});

describe('listUsers', () => {
  it('reads the type index and never the whole log', async () => {
    const store = new IndexedDbEventStore(await openKiloDb(dbName()), cfg);
    await createUser(store, { name: 'Awa', role: 'cashier', pin: '123456', actor: 's' });
    await store.appendMany(Array.from({ length: 50 }, () => fake(0) && drawer()));
    const all = vi.spyOn(store, 'all');
    expect((await listUsers(store)).map((u) => u.name)).toEqual(['Awa']);
    expect(all).not.toHaveBeenCalled();
  }, 30_000);
});

function drawer() {
  return {
    type: 'cash.drawer_opened' as const,
    actor: 'u',
    payload: { reason: 'manual' as const },
  };
}

describe('warm projection', () => {
  const seed = catalogueEvents({
    products: [{ id: 'p', kind: 'packaged', unit: 'piece', vatBps: 550 }],
    lots: [{ id: 'l1', productId: 'p', expiry: null, receivedAt: '2026-03-01T08:00:00Z', qty: 5 }],
  });
  const mk = (store: IndexedDbEventStore) =>
    createKilo({ store, clock: () => '2026-03-02T09:00:00.000Z', actor: 'u1' });

  it('a second createKilo starts from the cached projection and only reads newer events', async () => {
    const name = dbName();
    const store = new IndexedDbEventStore(await openKiloDb(name), cfg);
    await store.appendMany(seed);
    const first = mk(store);
    await first.state();
    await first.persistProjection();
    await store.append(drawer()); // arrives after the cache

    const reopened = new IndexedDbEventStore(await openKiloDb(name), cfg);
    const since = vi.spyOn(reopened, 'since');
    const live = await mk(reopened).state();
    expect(since.mock.calls[0]![0]).toBeGreaterThan(0); // started at the cached cursor
    expect(live.stockByLot.get('l1')).toBe(5);
    expect(live.eventCount).toBe(seed.length + 1);
    // identical to a cold rebuild
    const cold = (await import('./kilo/state.js')).KiloState.rebuild(await reopened.all());
    expect(JSON.stringify(live.toJSON())).toBe(JSON.stringify(cold.toJSON()));
  }, 30_000);

  it('a snapshot of another version or shape is ignored and the log is replayed', async () => {
    const name = dbName();
    const store = new IndexedDbEventStore(await openKiloDb(name), cfg);
    await store.appendMany(seed);
    const kilo = mk(store);
    await kilo.state();
    await kilo.persistProjection();
    const saved = (await store.loadProjection())!;

    const stale = { ...saved, version: 'old' };
    await store.saveProjection(stale);
    let s = await mk(store).state();
    expect(s.stockByLot.get('l1')).toBe(5);
    expect(s.eventCount).toBe(seed.length);

    const broken = { ...saved, data: { ...(saved.data as object), stockByLot: 'nope' } };
    await store.saveProjection(broken);
    s = await mk(store).state();
    expect(s.eventCount).toBe(seed.length);
    expect(s.stockByLot.get('l1')).toBe(5);

    const missing = { ...saved, data: { suppliers: new Map() } };
    await store.saveProjection(missing);
    s = await mk(store).state();
    expect(s.eventCount).toBe(seed.length);
  }, 30_000);
});
