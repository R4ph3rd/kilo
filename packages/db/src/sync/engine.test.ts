import { describe, expect, it } from 'vitest';
import type { KiloEvent } from '@kilo/core';
import { MemoryEventStore } from '../memory-store.js';
import { SyncEngine, PUSHED_SEQ_KEY, type SyncStatus } from './engine.js';
import {
  HttpTransport,
  TransportError,
  type PullResult,
  type PushResult,
  type SyncTransport,
} from './transport.js';

const draft = (n: number) => ({
  type: 'settings.changed' as const,
  actor: 'u',
  payload: { key: 'k', value: n },
});

class FakeTransport implements SyncTransport {
  pushed: KiloEvent[][] = [];
  down = false;
  remote: KiloEvent[] = [];
  pullLog: number[] = [];
  async push(_s: string, _d: string, events: KiloEvent[]): Promise<PushResult> {
    if (this.down) throw new TransportError('offline', 0);
    this.pushed.push(events);
    return { accepted: events.length, duplicates: 0, cursor: 0 };
  }
  async pull(_s: string, after: number, limit: number): Promise<PullResult> {
    if (this.down) throw new TransportError('offline', 0);
    this.pullLog.push(after);
    const events = this.remote.slice(after, after + limit);
    return {
      events,
      cursor: after + events.length,
      more: after + events.length < this.remote.length,
    };
  }
}

function setup(over: Partial<ConstructorParameters<typeof SyncEngine>[0]> = {}) {
  const store = new MemoryEventStore({ storeId: 'S', deviceId: 'A' });
  const transport = new FakeTransport();
  const engine = new SyncEngine({
    store,
    transport,
    storeId: 'S',
    deviceId: 'A',
    intervalMs: 1000,
    random: () => 0.5,
    ...over,
  });
  return { store, transport, engine };
}

describe('SyncEngine', () => {
  it('pushes unacknowledged events in batches and persists the cursor', async () => {
    const { store, transport, engine } = setup({ batchSize: 2 });
    await store.appendMany([1, 2, 3, 4, 5].map(draft));
    await engine.refreshPending();
    expect(engine.getStatus().pending).toBe(5);
    const status = await engine.syncNow();
    expect(transport.pushed.map((b) => b.length)).toEqual([2, 2, 1]);
    expect(status).toMatchObject({ state: 'synced', pending: 0 });
    expect(status.lastSyncAt).toBeDefined();
    expect(await store.getMeta(PUSHED_SEQ_KEY)).toBe('5');
    await engine.syncNow();
    expect(transport.pushed).toHaveLength(3); // nothing re-sent
  });

  it('keeps events pending offline, never blocks local writes, and recovers', async () => {
    const { store, transport, engine } = setup();
    transport.down = true;
    await store.append(draft(1));
    const s = await engine.syncNow();
    expect(s).toMatchObject({ state: 'offline', pending: 1, error: 'offline' });
    await store.append(draft(2)); // local write still works
    transport.down = false;
    expect(await engine.syncNow()).toMatchObject({ state: 'synced', pending: 0 });
    expect(transport.pushed.flat().map((e) => e.seq)).toEqual([1, 2]);
  });

  it('resumes a partially acknowledged push from the persisted cursor', async () => {
    const { store, transport, engine } = setup({ batchSize: 2 });
    await store.appendMany([1, 2, 3, 4].map(draft));
    let calls = 0;
    const real = transport.push.bind(transport);
    transport.push = async (...a) => {
      if (++calls === 2) throw new TransportError('cut', 0);
      return real(...a);
    };
    expect((await engine.syncNow()).state).toBe('offline');
    expect(await store.getMeta(PUSHED_SEQ_KEY)).toBe('2');
    expect((await engine.syncNow()).state).toBe('synced');
    expect(transport.pushed.flat().map((e) => e.seq)).toEqual([1, 2, 3, 4]);
  });

  it('pulls remote events, pages through, ignores its own, and resumes from the cursor', async () => {
    const { store, transport, engine } = setup();
    const other = new MemoryEventStore({ storeId: 'S', deviceId: 'B' });
    await other.appendMany([1, 2, 3].map(draft));
    const mine = await store.append(draft(9));
    transport.remote = [...(await other.all()), mine];
    await engine.syncNow();
    expect((await store.all()).filter((e) => e.deviceId === 'B')).toHaveLength(3);
    expect(await store.getMeta('sync.pullCursor')).toBe('4');
    await engine.syncNow();
    expect(transport.pullLog.at(-1)).toBe(4);
    expect((await store.all()).length).toBe(4);
  });

  it('reports received (last cycle) and receivedTotal (since start)', async () => {
    const { store, transport, engine } = setup();
    const other = new MemoryEventStore({ storeId: 'S', deviceId: 'B' });
    await other.appendMany([1, 2, 3].map(draft));
    transport.remote = [...(await other.all())];
    const first = await engine.syncNow();
    expect(first).toMatchObject({ received: 3, receivedTotal: 3 });
    // nothing new: last cycle 0, total kept
    expect(await engine.syncNow()).toMatchObject({ received: 0, receivedTotal: 3 });
    // a duplicated delivery is not counted
    transport.remote = [...transport.remote, ...(await other.all())];
    expect(await engine.syncNow()).toMatchObject({ received: 0, receivedTotal: 3 });
    const fourth = await other.append(draft(4));
    transport.remote = [...transport.remote, fourth];
    expect(await engine.syncNow()).toMatchObject({ received: 1, receivedTotal: 4 });
    expect((await store.all()).filter((e) => e.deviceId === 'B')).toHaveLength(4);
  });

  it('keeps receivedTotal and zeroes received when offline', async () => {
    const { transport, engine } = setup();
    const other = new MemoryEventStore({ storeId: 'S', deviceId: 'B' });
    await other.appendMany([1, 2].map(draft));
    transport.remote = [...(await other.all())];
    await engine.syncNow();
    transport.down = true;
    expect(await engine.syncNow()).toMatchObject({
      state: 'offline',
      received: 0,
      receivedTotal: 2,
    });
  });

  it('flags a conflict from the server', async () => {
    const { store, transport, engine } = setup();
    await store.append(draft(1));
    transport.push = async () => {
      throw new TransportError('fork', 409);
    };
    expect(await engine.syncNow()).toMatchObject({ state: 'offline', conflict: true });
  });

  it('backs off exponentially with jitter, capped, and resets on success', () => {
    const { engine } = setup({ maxBackoffMs: 30_000, random: () => 0 });
    expect(engine.nextDelayMs(0)).toBe(1000);
    expect(engine.nextDelayMs(1)).toBe(1000); // half of 2000 with zero jitter
    expect(engine.nextDelayMs(3)).toBe(4000);
    expect(engine.nextDelayMs(20)).toBe(15_000);
    const hi = setup({ maxBackoffMs: 30_000, random: () => 0.999999 }).engine;
    expect(hi.nextDelayMs(3)).toBeGreaterThan(7000);
    expect(hi.nextDelayMs(3)).toBeLessThanOrEqual(8000);
    expect(hi.nextDelayMs(50)).toBeLessThanOrEqual(30_000);
  });

  it('emits status to subscribers until unsubscribed', async () => {
    const { store, engine } = setup();
    const seen: SyncStatus['state'][] = [];
    const off = engine.status$.subscribe((s) => seen.push(s.state));
    await store.append(draft(1));
    await engine.syncNow();
    off();
    await engine.syncNow();
    expect(seen[0]).toBe('synced');
    expect(seen).toContain('syncing');
    expect(seen.at(-1)).toBe('synced');
    const n = seen.length;
    await engine.syncNow();
    expect(seen).toHaveLength(n);
  });

  it('shares one run between concurrent syncNow calls', async () => {
    const { transport, engine, store } = setup();
    await store.append(draft(1));
    await Promise.all([engine.syncNow(), engine.syncNow(), engine.syncNow()]);
    expect(transport.pushed).toHaveLength(1);
  });
});

describe('HttpTransport', () => {
  it('sends the bearer token and maps failures to TransportError', async () => {
    const calls: {
      url: string;
      init: { method: string; headers: Record<string, string>; body?: string };
    }[] = [];
    const t = new HttpTransport('https://x/', 'tok', async (url, init) => {
      calls.push({ url, init });
      return url.includes('/events?')
        ? { status: 200, json: async () => ({ events: [], cursor: 0, more: false }) }
        : { status: 401, json: async () => ({ error: 'unauthorized' }) };
    });
    await t.pull('S 1', 3, 10);
    expect(calls[0]!.url).toBe('https://x/v1/stores/S%201/events?after=3&limit=10');
    expect(calls[0]!.init.headers.authorization).toBe('Bearer tok');
    await expect(t.push('S', 'A', [])).rejects.toMatchObject({ status: 401 });
    const down = new HttpTransport('https://x', 't', async () => {
      throw new Error('ECONNREFUSED');
    });
    await expect(down.pull('S', 0, 1)).rejects.toMatchObject({ status: 0 });
  });
});

describe('SyncEngine push size', () => {
  it('splits a push by bytes and still sends an oversized event alone', async () => {
    const { store, transport, engine } = setup({ maxBatchBytes: 1_000 });
    const big = (n: number) => ({
      type: 'settings.changed' as const,
      actor: 'u',
      payload: { key: `k${n}`, value: 'x'.repeat(n === 3 ? 2_000 : 200) },
    });
    await store.appendMany([1, 2, 3, 4].map(big));
    expect(await engine.syncNow()).toMatchObject({ state: 'synced', pending: 0 });
    expect(transport.pushed.map((b) => b.map((e) => e.seq))).toEqual([[1], [2], [3], [4]]);
    const roomy = setup({ maxBatchBytes: 1_100 });
    await roomy.store.appendMany([1, 2, 4].map(big));
    await roomy.engine.syncNow();
    expect(roomy.transport.pushed.map((b) => b.length)).toEqual([2, 1]);
  });
});
