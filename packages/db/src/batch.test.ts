import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { EventDraft } from '@kilo/core';
import { BATCH_FLUSH_EVERY } from './batch-backend.js';
import { IndexedDbEventStore, openKiloDb } from './indexeddb-store.js';
import { MemoryEventStore } from './memory-store.js';

const cfg = { storeId: 'S', deviceId: 'D' };
const draft: EventDraft = {
  type: 'cash.drawer_opened',
  actor: 'u',
  payload: { reason: 'manual' },
};

describe('ChainedEventStore.batch', () => {
  it('holds writes, flushes in chunks, keeps one chain and notifies once', async () => {
    const store = new MemoryEventStore(cfg);
    const counts: number[] = [];
    store.subscribe((c) => counts.push(c.count));
    await store.append(draft);
    await store.batch(async () => {
      await store.append(draft);
      expect(store.memory.events).toHaveLength(1);
      // Sync must not see an event that is not stored yet.
      expect((await store.ownAfter(0)).map((e) => e.seq)).toEqual([1]);
      expect((await store.head()).seq).toBe(2);
      for (let i = 0; i < BATCH_FLUSH_EVERY; i++) await store.append(draft);
      expect(store.memory.events.length).toBeGreaterThan(1);
    });
    expect(store.memory.events).toHaveLength(BATCH_FLUSH_EVERY + 2);
    expect(counts).toEqual([1, BATCH_FLUSH_EVERY + 1]);
    expect(await store.verify()).toEqual({ ok: true });
  });

  it('stores what was written when the work throws', async () => {
    const store = new MemoryEventStore(cfg);
    await expect(
      store.batch(async () => {
        await store.appendMany([draft, draft]);
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(store.memory.events).toHaveLength(2);
    await store.append(draft);
    expect(await store.verify()).toEqual({ ok: true });
  });

  it('since() follows cursors across the batch without missing an event', async () => {
    const store = new IndexedDbEventStore(await openKiloDb('batch-cursor'), cfg);
    await store.append(draft);
    const first = await store.since(0);
    let inside = first.cursor;
    await store.batch(async () => {
      await store.append(draft);
      const a = await store.since(inside);
      expect(a.events.map((e) => e.seq)).toEqual([2]);
      await store.append(draft);
      const b = await store.since(a.cursor);
      expect(b.events.map((e) => e.seq)).toEqual([3]);
      inside = b.cursor;
    });
    await store.append(draft);
    const after = await store.since(inside);
    // A reader that saw the whole batch resumes at its end: nothing is read twice.
    expect(after.events.map((e) => e.seq)).toEqual([4]);
    expect((await store.since(after.cursor)).events).toEqual([]);
  });

  it('a reader that saw part of a batch reads it again from its start', async () => {
    const store = new MemoryEventStore(cfg);
    await store.append(draft);
    let partial = 0;
    await store.batch(async () => {
      await store.append(draft);
      partial = (await store.since(1)).cursor;
      await store.append(draft);
    });
    expect((await store.since(partial)).events.map((e) => e.seq)).toEqual([2, 3]);
  });

  it('a cursor of an earlier batch still works inside a later one', async () => {
    const store = new MemoryEventStore(cfg);
    let old = 0;
    await store.batch(async () => {
      await store.append(draft);
      old = (await store.since(0)).cursor;
    });
    await store.append(draft);
    await store.batch(async () => {
      expect((await store.since(old)).events.map((e) => e.seq)).toEqual([2]);
    });
  });

  it('rejects and stores nothing more when another writer took the same seq', async () => {
    const db = await openKiloDb('batch-conflict');
    const store = new IndexedDbEventStore(db, cfg);
    const other = new IndexedDbEventStore(db, cfg);
    await expect(
      store.batch(async () => {
        await store.append(draft);
        await other.append(draft);
      }),
    ).rejects.toThrow('Append refused by backend: conflict');
    expect(await store.all()).toHaveLength(1);
    await store.append(draft);
    expect(await store.verify()).toEqual({ ok: true });
  });

  it('delays a remote import until the batch is stored', async () => {
    const remote = new MemoryEventStore({ storeId: 'S', deviceId: 'R' });
    const event = await remote.append(draft);
    const store = new MemoryEventStore(cfg);
    let imported: Promise<unknown> = Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const running = store.batch(async () => {
      await store.append(draft);
      imported = store.importRemote([event]);
      await gate;
      expect(await store.all()).toHaveLength(1);
    });
    release();
    await running;
    expect(await imported).toMatchObject({ imported: 1 });
    expect(store.memory.events.map((e) => e.deviceId)).toEqual(['D', 'R']);
  });
});
