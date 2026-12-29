// K-PLT-162: the pull restarts when the build knows more, and unreadable events are asked again.
import { describe, expect, it } from 'vitest';
import {
  KILO_EVENT_TYPES,
  validateEventPayload,
  type KiloEvent,
  type StockReason,
} from '@kilo/core';
import { MemoryEventStore } from '../memory-store.js';
import {
  CATCH_UP_KEY,
  KNOWN_SCHEMA_KEY,
  NEEDS_UPDATE_KEY,
  PULL_CURSOR_KEY,
  SyncEngine,
} from './engine.js';
import { needsNewerVersion, STOCK_REASONS, syncSchema } from './schema.js';
import { TransportError, type PullResult, type SyncTransport } from './transport.js';

/** Serves `remote` in pages of two; records the `after` of each pull. */
class Server implements SyncTransport {
  remote: KiloEvent[] = [];
  asked: number[] = [];
  /** Pull calls (from 1) that fail. */
  cut = new Set<number>();
  async push() {
    return { accepted: 0, duplicates: 0, cursor: 0 };
  }
  async pull(_s: string, after: number): Promise<PullResult> {
    this.asked.push(after);
    if (this.cut.has(this.asked.length)) throw new TransportError('cut', 0);
    const events = this.remote.slice(after, after + 2);
    const cursor = after + events.length;
    return { events: structuredClone(events), cursor, more: cursor < this.remote.length };
  }
}

async function setup(count = 6) {
  const other = new MemoryEventStore({ storeId: 'S', deviceId: 'B' });
  await other.appendMany(
    Array.from({ length: count }, (_, n) => ({
      type: 'settings.changed' as const,
      actor: 'u',
      payload: { key: 'k', value: n },
    })),
  );
  const server = new Server();
  server.remote = await other.all();
  const store = new MemoryEventStore({ storeId: 'S', deviceId: 'A' });
  const start = () =>
    new SyncEngine({ store, transport: server, storeId: 'S', deviceId: 'A', intervalMs: 1000 });
  return { server, store, start };
}

describe('sync schema fingerprint', () => {
  it('covers every event type and stock reason, so none can be added without changing it', () => {
    const [types, reasons] = syncSchema()
      .split(';')
      .map((part) => part.split(':')[1]!.split(','));
    expect(types).toEqual([...KILO_EVENT_TYPES].sort());
    expect(reasons).toEqual([...STOCK_REASONS].sort());
    expect(syncSchema([...KILO_EVENT_TYPES, 'new.type'])).not.toBe(syncSchema());
    expect(syncSchema(KILO_EVENT_TYPES, [...STOCK_REASONS, 'gift'])).not.toBe(syncSchema());
    expect(syncSchema([...KILO_EVENT_TYPES].reverse())).toBe(syncSchema());
  });

  it('lists the reasons the payload guard accepts', () => {
    const payload = (reason: StockReason | 'gift') => ({
      lotId: 'l',
      productId: 'p',
      quantity: 1,
      reason,
      refId: null,
    });
    for (const r of STOCK_REASONS) {
      expect(validateEventPayload('stock.moved', payload(r))).toBeUndefined();
    }
    expect(validateEventPayload('stock.moved', payload('gift'))).toBeDefined();
  });

  it('tells a version gap from a broken event', () => {
    expect(needsNewerVersion('malformed event: unknown type')).toBe(true);
    expect(needsNewerVersion('malformed event: invalid stock.moved payload: reason: x')).toBe(true);
    expect(needsNewerVersion('hash mismatch')).toBe(false);
    expect(needsNewerVersion('malformed event: seq must be an integer >= 1')).toBe(false);
  });
});

describe('pull restart after an update', () => {
  it.each([undefined, 'types:a;reasons:b'])(
    'restarts from zero once when the stored fingerprint is %s',
    async (stored) => {
      const { server, store, start } = await setup();
      await store.saveMeta(PULL_CURSOR_KEY, '6');
      if (stored) await store.saveMeta(KNOWN_SCHEMA_KEY, stored);
      const engine = start();
      await engine.syncNow();
      expect(server.asked).toEqual([0, 2, 4]);
      expect(await store.all()).toHaveLength(6);
      expect(await store.getMeta(KNOWN_SCHEMA_KEY)).toBe(syncSchema());
      await engine.syncNow();
      await start().syncNow();
      expect(server.asked).toEqual([0, 2, 4, 6, 6]);
      expect(await store.all()).toHaveLength(6);
    },
  );

  it('resumes an interrupted restart and marks it done only at the end', async () => {
    const { server, store, start } = await setup();
    await store.saveMeta(PULL_CURSOR_KEY, '6');
    server.cut = new Set([2]);
    expect((await start().syncNow()).state).toBe('offline');
    expect(await store.getMeta(CATCH_UP_KEY)).toBe(syncSchema());
    expect(await store.getMeta(KNOWN_SCHEMA_KEY)).toBeUndefined();
    // the app is closed and opened again
    expect((await start().syncNow()).state).toBe('synced');
    expect(server.asked).toEqual([0, 2, 2, 4]);
    expect(await store.getMeta(KNOWN_SCHEMA_KEY)).toBe(syncSchema());
  });
});

describe('events this build cannot read', () => {
  it('flags them, keeps selling, and gets them after the update', async () => {
    const { server, store, start } = await setup();
    const good = server.remote[2]!;
    // a type from a newer version, at position 3
    server.remote[2] = { ...good, type: 'loyalty.granted' } as unknown as KiloEvent;
    const engine = start();
    expect(await engine.syncNow()).toMatchObject({
      state: 'synced',
      needsUpdate: true,
      rejected: 1,
    });
    expect(await store.all()).toHaveLength(5);
    expect(await store.getMeta(NEEDS_UPDATE_KEY)).toBe('2');
    await store.append({ type: 'settings.changed', actor: 'u', payload: { key: 'a', value: 1 } });
    expect(await engine.syncNow()).toMatchObject({ needsUpdate: true });

    // restarted without an update: asked again from there, still flagged, and shown offline
    server.asked = [];
    server.cut = new Set([1]);
    const again = start();
    await again.refreshPending();
    expect(again.getStatus().needsUpdate).toBe(true);
    expect(await again.syncNow()).toMatchObject({ state: 'offline', needsUpdate: true });
    expect(await again.syncNow()).toMatchObject({ state: 'synced', needsUpdate: true });
    expect(server.asked).toEqual([2, 2, 4]);

    // updated: the same event is now readable
    server.remote[2] = good;
    server.asked = [];
    server.cut = new Set();
    const updated = await start().syncNow();
    expect(server.asked).toEqual([2, 4]);
    expect(updated).toMatchObject({ state: 'synced', received: 1 });
    expect(updated.needsUpdate).toBeUndefined();
    expect(await store.getMeta(NEEDS_UPDATE_KEY)).toBe('');
    expect((await store.all()).filter((e) => e.deviceId === 'B')).toHaveLength(6);
  });

  it('does not ask again for an event whose hash is wrong', async () => {
    const { server, store, start } = await setup();
    server.remote[2] = { ...server.remote[2]!, hash: '0'.repeat(64) };
    const status = await start().syncNow();
    expect(status).toMatchObject({ rejected: 1 });
    expect(status.needsUpdate).toBeUndefined();
    expect(await store.getMeta(NEEDS_UPDATE_KEY)).toBeUndefined();
  });
});
