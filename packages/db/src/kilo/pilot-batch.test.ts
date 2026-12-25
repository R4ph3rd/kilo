import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SimulatedSigner, type KiloEvent } from '@kilo/core';
import { IndexedDbEventStore, openKiloDb } from '../indexeddb-store.js';
import { MemoryEventStore } from '../memory-store.js';
import type { EventStore } from '../event-store.js';
import { PILOT_BASE_DAY, readPilot, simVerifier } from './acceptance-m5.support.js';
import { createKilo } from './commands.js';
import { loadPilotDataset } from './pilot-seed.js';
import { KiloState } from './state.js';

// K-PLT-138: the trial load groups its writes. The proof that nothing else changed: the same
// loader, once with one write per append (no `batch` on the store, as before) and once grouped on
// the web store (IndexedDB), gives the same log, event for event, hashes and signatures included.
// Ids, random salts and clocks are made deterministic so the whole events can be compared.

function deterministicRandom(): void {
  let ids = 0;
  let bytes = 0;
  vi.spyOn(globalThis.crypto, 'randomUUID').mockImplementation(
    () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`,
  );
  vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((array) => {
    const view = array as unknown as Uint8Array;
    for (let i = 0; i < view.length; i++) view[i] = ++bytes % 251;
    return array;
  });
}

async function load(file: Parameters<typeof readPilot>[0], store: EventStore, clock: ClockBox) {
  const kilo = createKilo({
    store,
    clock: () => clock.now,
    actor: 'u1',
    role: 'manager',
    deviceId: 'A',
    signer: new SimulatedSigner('pilot-batch'),
    auditVerifier: simVerifier,
  });
  const result = await loadPilotDataset(kilo, readPilot(file), {
    now: '2026-11-23T20:00:00.000Z',
    baseDay: PILOT_BASE_DAY,
    setClock: (iso) => {
      clock.now = iso;
    },
    store,
  });
  return { kilo, result };
}

interface ClockBox {
  now: string;
}
const config = (clock: ClockBox) => ({ storeId: 'S', deviceId: 'A', now: () => clock.now });

/** The pre-K-PLT-138 write path: the same store with no `batch`. */
function withoutBatch(store: EventStore): EventStore {
  return new Proxy(store, {
    get(target, key) {
      if (key === 'batch') return undefined;
      const value = Reflect.get(target, key) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

const typeAndHash = (e: KiloEvent) => `${e.seq} ${e.type} ${e.hash}`;

afterEach(() => vi.restoreAllMocks());

describe('loadPilotDataset with grouped writes', () => {
  it.each(['pilot_greengrocer.json', 'pilot_bulk.json'] as const)(
    '%s: same log, same state, chain valid',
    async (file) => {
      deterministicRandom();
      const oldClock = { now: '2026-10-01T00:00:00.000Z' };
      const plain = new MemoryEventStore(config(oldClock));
      const before = await load(file, withoutBatch(plain), oldClock);

      vi.restoreAllMocks();
      deterministicRandom();
      const newClock = { now: '2026-10-01T00:00:00.000Z' };
      const db = await openKiloDb(`batch-${file}`);
      const web = new IndexedDbEventStore(db, config(newClock));
      let notifications = 0;
      web.subscribe(() => notifications++);
      const after = await load(file, web, newClock);

      const expected = await plain.all();
      const got = await web.all();
      expect(got.map(typeAndHash)).toEqual(expected.map(typeAndHash));
      expect(got).toEqual(expected);
      expect(after.result).toEqual(before.result);
      expect(notifications).toBe(1);

      expect(await web.verify()).toEqual({ ok: true });

      // Same state: the read model kept during the load, and one rebuilt from the stored log.
      const state = (await after.kilo.state()).toSnapshot();
      expect(state).toEqual((await before.kilo.state()).toSnapshot());
      expect(state).toEqual(KiloState.rebuild(got).toSnapshot());
      // Last: the audit journals itself (it appends an event).
      expect((await after.kilo.auditChain()).ok).toBe(true);
      db.close();
    },
    60_000,
  );
});
