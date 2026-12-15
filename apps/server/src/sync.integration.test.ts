import { expect, it } from 'vitest';
import type { EventDraft, KiloEvent } from '@kilo/core';
import {
  InProcessTransport,
  MemoryEventStore,
  SyncEngine,
  verifyEvents,
  type PullResult,
  type PushResult,
  type SyncTransport,
} from '../../../packages/db/src/index';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { describeRepos, newRepo } from './test-support';

const tokens = () =>
  new DeviceTokens({
    tokA: { storeId: 'S', deviceId: 'A' },
    tokB: { storeId: 'S', deviceId: 'B' },
  });

const draft = (n: number): EventDraft => ({
  type: 'settings.changed',
  actor: 'u',
  payload: { key: 'k', value: n },
});

/** Wraps a transport with a network switch and optional misbehaviour. */
class Net implements SyncTransport {
  online = true;
  duplicatePush = false;
  reorderPush = false;
  constructor(private readonly inner: SyncTransport) {}
  private check() {
    if (!this.online) throw Object.assign(new Error('network down'), { status: 0 });
  }
  async push(s: string, d: string, events: KiloEvent[]): Promise<PushResult> {
    this.check();
    const batch = this.reorderPush ? [...events].reverse() : events;
    const res = await this.inner.push(s, d, batch);
    if (this.duplicatePush) await this.inner.push(s, d, batch);
    return res;
  }
  async pull(s: string, after: number, limit: number): Promise<PullResult> {
    this.check();
    return this.inner.pull(s, after, limit);
  }
}

function device(app: ReturnType<typeof buildApp>, id: 'A' | 'B', clockStart: number) {
  let t = clockStart;
  const store = new MemoryEventStore({
    storeId: 'S',
    deviceId: id,
    now: () => new Date(t++).toISOString(),
  });
  const net = new Net(new InProcessTransport(app, `tok${id}`));
  const engine = new SyncEngine({
    store,
    transport: net,
    storeId: 'S',
    deviceId: id,
    intervalMs: 1000,
    batchSize: 120,
  });
  return { store, net, engine };
}

const ids = (events: KiloEvent[]) => events.map((e) => e.id).sort();

async function serverReport(app: ReturnType<typeof buildApp>) {
  const res = await app.inject({
    method: 'GET',
    url: '/v1/stores/S/verify',
    headers: { authorization: 'Bearer tokA' },
  });
  return res.json() as {
    ok: boolean;
    devices: { deviceId: string; count: number; gaps: unknown[] }[];
  };
}

describeRepos('two devices and a server', () => {
  it('converges after a 4 h cut: 500 events on A, 200 on B, zero duplicates, all chains verify', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const a = device(app, 'A', Date.UTC(2026, 0, 5, 8));
    const b = device(app, 'B', Date.UTC(2026, 0, 5, 8));
    a.net.online = false;
    await a.store.appendMany(Array.from({ length: 500 }, (_, i) => draft(i)));
    await b.store.appendMany(Array.from({ length: 200 }, (_, i) => draft(i)));

    expect((await a.engine.syncNow()).state).toBe('offline');
    expect(a.engine.getStatus().pending).toBe(500);
    expect((await b.engine.syncNow()).state).toBe('synced');

    a.net.online = true; // the network is back after 4 h
    expect((await a.engine.syncNow()).state).toBe('synced');
    expect((await b.engine.syncNow()).state).toBe('synced');
    expect((await a.engine.syncNow()).pending).toBe(0);

    const ea = await a.store.all();
    const eb = await b.store.all();
    expect(ea).toHaveLength(700);
    expect(ids(ea)).toEqual(ids(eb));
    expect(new Set(ids(ea)).size).toBe(700);
    expect((await a.store.verify()).ok).toBe(true);
    expect((await b.store.verify()).ok).toBe(true);
    expect(await verifyEvents(ea, 'A')).toEqual({ ok: true });
    const report = await serverReport(app);
    expect(report.ok).toBe(true);
    expect(report.devices.map((d) => [d.deviceId, d.count])).toEqual([
      ['A', 500],
      ['B', 200],
    ]);
  });

  it('survives duplicated, reordered and interrupted batches', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const a = device(app, 'A', Date.UTC(2026, 0, 5, 8));
    const b = device(app, 'B', Date.UTC(2026, 0, 5, 8));
    a.net.duplicatePush = true;
    a.net.reorderPush = true;
    await a.store.appendMany(Array.from({ length: 300 }, (_, i) => draft(i)));
    await b.store.appendMany(Array.from({ length: 50 }, (_, i) => draft(i)));
    for (let round = 0; round < 3; round++) {
      await a.engine.syncNow();
      await b.engine.syncNow();
      if (round === 0) {
        a.net.online = false; // delayed: the next round fails, then recovers
        await a.store.appendMany([draft(1000), draft(1001)]);
        expect((await a.engine.syncNow()).state).toBe('offline');
        a.net.online = true;
      }
    }
    await a.engine.syncNow();
    await b.engine.syncNow();
    const ea = await a.store.all();
    expect(ea).toHaveLength(352);
    expect(ids(ea)).toEqual(ids(await b.store.all()));
    expect((await serverReport(app)).ok).toBe(true);
    expect((await a.store.verify()).ok).toBe(true);
    expect((await b.store.verify()).ok).toBe(true);
  });

  it('a device that pulls late chunks of the other chain still verifies', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const a = device(app, 'A', Date.UTC(2026, 0, 5, 8));
    const b = device(app, 'B', Date.UTC(2026, 0, 5, 8));
    await a.store.appendMany(Array.from({ length: 40 }, (_, i) => draft(i)));
    await a.engine.syncNow();
    const all = await a.store.all();
    // B receives A's events shuffled and twice, directly.
    const shuffled = [...all].sort((x, y) => ((x.seq * 7919) % 41) - ((y.seq * 7919) % 41));
    await b.store.importRemote(shuffled);
    const again = await b.store.importRemote(shuffled);
    expect(again.imported).toBe(0);
    expect(again.duplicates).toBe(40);
    await b.engine.syncNow();
    expect((await b.store.all()).length).toBe(40);
    expect((await b.store.verify()).ok).toBe(true);
  });

  it('writes are never blocked while the engine is offline and the sync loop runs', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const a = device(app, 'A', Date.UTC(2026, 0, 5, 8));
    a.net.online = false;
    a.engine.start();
    await a.store.append(draft(1));
    await a.store.append(draft(2));
    a.engine.stop();
    expect((await a.store.all()).length).toBe(2);
  });
});
