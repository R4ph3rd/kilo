import { expect, it } from 'vitest';
import type { KiloEvent } from '@kilo/core';
import {
  computeDayZ,
  createKilo,
  InProcessTransport,
  KiloState,
  MemoryEventStore,
  SyncEngine,
  verifyEvents,
  type PullResult,
  type PushResult,
  type SyncTransport,
} from '../../../packages/db/src/index';
import { catalogueEvents } from '../../../packages/db/src/kilo/test-util';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { describeRepos, newRepo } from './test-support';

/** K-POS-002: a register records four hours of sales with no network, then syncs. */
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

describeRepos('4 h offline day of sales', () => {
  it('loses and duplicates nothing; the chain verifies on the server', async () => {
    const app = buildApp({
      repository: await newRepo(),
      tokens: new DeviceTokens({
        tokA: { storeId: 'S', deviceId: 'A' },
        tokB: { storeId: 'S', deviceId: 'B' },
      }),
    });
    let clock = Date.UTC(2026, 2, 10, 8, 0, 0);
    const store = new MemoryEventStore({
      storeId: 'S',
      deviceId: 'A',
      now: () => new Date(clock).toISOString(),
    });
    const net = new Net(new InProcessTransport(app, 'tokA'));
    const engine = new SyncEngine({
      store,
      transport: net,
      storeId: 'S',
      deviceId: 'A',
      intervalMs: 1000,
      batchSize: 100,
    });
    const kilo = createKilo({
      store,
      clock: () => new Date(clock).toISOString(),
      actor: 'u1',
      role: 'manager',
      deviceId: 'A',
    });

    await store.appendMany(
      catalogueEvents({
        products: [
          { id: 'pk', kind: 'packaged', unit: 'piece', vatBps: 550 },
          { id: 'tom', kind: 'produce', unit: 'kg', vatBps: 550 },
        ],
        lots: [
          {
            id: 'l1',
            productId: 'pk',
            expiry: '2027-01-01',
            receivedAt: '2026-03-01T00:00:00Z',
            qty: 900_000,
          },
          {
            id: 'l2',
            productId: 'tom',
            expiry: '2026-04-01',
            receivedAt: '2026-03-01T00:00:00Z',
            qty: 900_000,
          },
        ],
        prices: [
          { id: 's1', productId: 'pk', unitPriceMicros: 2_500_000, from: '2026-03-01T00:00:00Z' },
          { id: 's2', productId: 'tom', unitPriceMicros: 4_000_000, from: '2026-03-01T00:00:00Z' },
        ],
      }),
    );
    expect((await engine.syncNow()).state).toBe('synced');

    net.online = false; // the network is cut
    const refundable: { saleId: string; lineId: string }[] = [];
    const sales = 120;
    for (let i = 0; i < sales; i++) {
      clock += 2 * 60_000; // 120 tickets over 4 h
      const r = await kilo.completeSale({
        lines: [
          { kind: 'unit', productId: 'pk', quantityMilli: 1000 + (i % 3) * 1000 },
          { kind: 'weight', productId: 'tom', grossGrams: 400 + i, tareGrams: 20 },
        ],
        payments: [{ method: 'cash', amountMicros: 50_000_000 }],
      });
      if (i % 20 === 0) refundable.push({ saleId: r.sale.id, lineId: r.sale.lines[0]!.id });
      if (i % 15 === 0) await kilo.openDrawer('sale');
      if (i % 40 === 0)
        await kilo.abandonTicket({
          lines: [{ kind: 'unit', productId: 'pk', quantityMilli: 1000 }],
        });
    }
    for (const r of refundable)
      await kilo.refund(r.saleId, [{ saleLineId: r.lineId, quantity: 1000 }], 'cash');
    const closing = await kilo.closeDay(0, 0);

    expect((await engine.syncNow()).state).toBe('offline');
    const local = await store.all();
    expect(engine.getStatus().pending).toBeGreaterThan(sales);

    net.online = true; // back after 4 h
    expect((await engine.syncNow()).state).toBe('synced');
    expect((await engine.syncNow()).pending).toBe(0);
    await engine.syncNow(); // a repeat changes nothing

    const report = (
      await app.inject({
        method: 'GET',
        url: '/v1/stores/S/verify',
        headers: { authorization: 'Bearer tokA' },
      })
    ).json() as { ok: boolean; devices: { deviceId: string; count: number; gaps: unknown[] }[] };
    expect(report.ok).toBe(true);
    expect(report.devices.map((d) => [d.deviceId, d.count, d.gaps.length])).toEqual([
      ['A', local.length, 0],
    ]);

    // a second register pulls everything: same events, same Z, valid chain, no duplicate
    const storeB = new MemoryEventStore({ storeId: 'S', deviceId: 'B' });
    const engineB = new SyncEngine({
      store: storeB,
      transport: new InProcessTransport(app, 'tokB'),
      storeId: 'S',
      deviceId: 'B',
      intervalMs: 1000,
      batchSize: 100,
    });
    await engineB.syncNow();
    const onB = await storeB.all();
    expect(onB.map((e) => e.id).sort()).toEqual(local.map((e) => e.id).sort());
    expect(new Set(onB.map((e) => e.id)).size).toBe(local.length);
    expect(await verifyEvents(onB, 'A')).toEqual({ ok: true });
    const stateB = KiloState.rebuild(onB);
    expect(stateB.salesById.size).toBe(sales);
    expect(computeDayZ(stateB, 'A', '2026-03-10', 0)).toEqual(closing.z);
    expect(stateB.closures.has('A|2026-03-10')).toBe(true);
  });
});
