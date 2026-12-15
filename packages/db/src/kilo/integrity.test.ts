import { describe, expect, it } from 'vitest';
import type { EventDraft, KiloEvent } from '@kilo/core';
import { hashEvent, KILO_EVENT_TYPES, type UnhashedEvent } from '@kilo/core';
import 'fake-indexeddb/auto';
import { createKilo } from './commands.js';
import { KiloState } from './state.js';
import { seedCatalogue } from './test-util.js';
import { IndexedDbBackend, openKiloDb } from '../indexeddb-store.js';
import { MemoryBackend, MemoryEventStore } from '../memory-store.js';

class FlakyBackend extends MemoryBackend {
  failAt: number | null = null;
  calls = 0;
  override async add(event: KiloEvent) {
    if (this.failAt !== null && ++this.calls === this.failAt) throw new Error('disk full');
    return super.add(event);
  }
}

function build(backend = new MemoryBackend()) {
  let n = 0;
  let t = 0;
  const store = new MemoryEventStore(
    {
      storeId: 'S',
      deviceId: 'D',
      now: () => new Date(Date.UTC(2026, 0, 1, 8, 0, t++)).toISOString(),
      newId: () => `ev${++n}`,
    },
    backend,
  );
  let k = 0;
  const mk = () =>
    createKilo({
      store,
      clock: () => '2026-01-05T09:00:00.000Z',
      actor: 'u1',
      newId: () => `id${++k}`,
    });
  return { store, mk };
}

describe('F1: atomic appendMany', () => {
  it('retry after a mid-batch failure leaves 3 lots and stock 36 000', async () => {
    const backend = new FlakyBackend();
    const { store, mk } = build(backend);
    const kilo = mk();
    const c = await seedCatalogue(kilo);
    const delivery = await kilo.openDelivery({
      supplierId: c.supplier.id,
      number: 'BL',
      date: '2026-01-05',
    });
    for (const lot of ['L1', 'L2', 'L3']) {
      await kilo.addLine(delivery.id, {
        supplierProductId: c.spPackaged.id,
        packCount: 1,
        priceMicros: 1_000_000,
        lotNumber: lot,
        expiry: '2026-12-31',
        expiryKind: 'DLC',
      });
    }
    const before = (await store.all()).length;
    backend.calls = 0;
    backend.failAt = 5;
    await expect(kilo.validateDelivery(delivery.id)).rejects.toThrow('disk full');
    expect((await store.all()).length).toBe(before); // nothing partial
    expect(await store.verify()).toEqual({ ok: true });

    backend.failAt = null;
    const retry = mk(); // fresh instance
    expect((await retry.validateDelivery(delivery.id)).ok).toBe(true);
    const s = await retry.state();
    expect([...s.lots.values()].filter((l) => l.deliveryId === delivery.id)).toHaveLength(3);
    expect(s.stockByProduct.get(c.packaged.id)).toBe(36_000);
  });

  it('memory addMany refuses a batch containing a duplicate and stores nothing', async () => {
    const { store } = build();
    const e = await store.append({
      type: 'cash.drawer_opened',
      actor: 'u',
      payload: { reason: 'manual' },
    });
    const backend = new MemoryBackend();
    await backend.add(e);
    const next = { ...e, id: 'x', seq: 2 } as KiloEvent;
    expect(await backend.addMany([next, e])).toBe('duplicate');
    expect(backend.events).toHaveLength(1);
  });

  it('IndexedDB addMany is one transaction: a conflict in the batch stores nothing', async () => {
    const backend = new IndexedDbBackend(await openKiloDb('atomic-test'));
    const mkEv = (id: string, seq: number) =>
      ({
        id,
        storeId: 'S',
        deviceId: 'D',
        seq,
        at: '2026-01-01T00:00:00.000Z',
        actor: 'u',
        type: 'cash.drawer_opened',
        payload: { reason: 'manual' },
        prevHash: 'a'.repeat(64),
        hash: 'b'.repeat(64),
      }) as KiloEvent;
    await backend.add(mkEv('e1', 1));
    expect(await backend.addMany([mkEv('e2', 2), mkEv('e3', 3), mkEv('e4', 1)])).toBe('conflict');
    expect((await backend.all()).map((e) => e.id)).toEqual(['e1']);
    expect(await backend.addMany([mkEv('e2', 2), mkEv('e3', 3)])).toBe('added');
    expect(await backend.all()).toHaveLength(3);
  });
});

async function remote(
  type: string,
  payload: unknown,
  deviceId: string,
  seq: number,
  prevHash = '0'.repeat(64),
): Promise<KiloEvent> {
  const unhashed = {
    id: `r-${deviceId}-${seq}`,
    storeId: 'S',
    deviceId,
    seq,
    at: '2026-01-02T00:00:00.000Z',
    actor: 'u',
    type,
    payload,
  } as UnhashedEvent;
  const hash = await hashEvent(prevHash, unhashed);
  return { ...unhashed, prevHash, hash } as KiloEvent;
}

describe('F2: remote events imported during a command', () => {
  it('appear in the next state()', async () => {
    const { store, mk } = build();
    const kilo = mk();
    await kilo.createSupplier({ name: 'Local' });
    await kilo.state();
    const incoming = await remote(
      'supplier.created',
      { supplier: { id: 'sup-r', name: 'Remote', siret: null, leadTimeDays: null } },
      'D2',
      1,
    );
    // Land the import in the middle of a command: right before its own append.
    const realAppend = store.append.bind(store);
    store.append = async (d: EventDraft) => {
      await store.importRemote([incoming]);
      return realAppend(d);
    };
    await kilo.createSupplier({ name: 'Local 2' });
    store.append = realAppend;
    const s = await kilo.state();
    expect([...s.suppliers.values()].map((x) => x.name).sort()).toEqual([
      'Local',
      'Local 2',
      'Remote',
    ]);
    expect(s.suppliers.size).toBe((await mk().state()).suppliers.size);
  });
});

describe('F3: payload validation', () => {
  it.each(KILO_EVENT_TYPES.map((t) => [t]))(
    'importRemote rejects a malformed %s and apply never throws',
    async (type) => {
      const { store } = build();
      const ev = await remote(type, {}, 'D2', 1);
      const res = await store.importRemote([ev]);
      expect(res.imported).toBe(0);
      expect(res.rejected[0]?.reason).toMatch(/malformed event/);
      const state = new KiloState();
      expect(() => state.apply(ev)).not.toThrow();
      expect(state.invalidEvents).toHaveLength(1);
      expect(state.eventCount).toBe(0);
    },
  );

  it('local append refuses an invalid payload', async () => {
    const { store } = build();
    await expect(
      store.append({ type: 'lot.created', actor: 'u', payload: {} } as never),
    ).rejects.toThrow(/Invalid event/);
    await expect(
      store.appendMany([
        { type: 'cash.drawer_opened', actor: 'u', payload: { reason: 'manual' } },
        { type: 'lot.created', actor: 'u', payload: {} } as never,
      ]),
    ).rejects.toThrow(/Invalid event/);
    expect(await store.all()).toHaveLength(0);
  });
});
