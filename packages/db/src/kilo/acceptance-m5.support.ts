// Shared helpers of the M5 acceptance tests (K-PLT-061). Test support only: not exported by the package.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  fromBase64Url,
  SimulatedSigner,
  WebCryptoSigner,
  type KiloEvent,
  type Signer,
  type Verifier,
} from '@kilo/core';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo, type Kilo } from './commands.js';
import { loadPilotDataset, type PilotDataset, type PilotLoadResult } from './pilot-seed.js';

export const PILOT_BASE_DAY = '2026-11-23'; // a Monday
const FX = resolve(__dirname, '../../../../analytics/fixtures');

export const readPilot = (name: 'pilot_bulk.json' | 'pilot_greengrocer.json'): PilotDataset =>
  JSON.parse(readFileSync(resolve(FX, name), 'utf8')) as PilotDataset;

/** The simulator's public key carries its secret: rebuild a verifier from it. */
export const simVerifier = async (jwk: Record<string, unknown>): Promise<Verifier> =>
  new SimulatedSigner(new TextDecoder().decode(fromBase64Url(String(jwk.x)) ?? new Uint8Array()));

export interface Register {
  kilo: Kilo;
  store: MemoryEventStore;
  /** Shared, movable UTC instant used by the store and the commands. */
  clock: { now: string };
}

/** A register (device) with a movable clock and a simulated signer. */
export function makeRegister(
  deviceId: string,
  opts: { storeId?: string; start?: string; store?: MemoryEventStore; signer?: Signer } = {},
): Register {
  const clock = { now: opts.start ?? '2026-10-01T00:00:00.000Z' };
  let n = 0;
  const store =
    opts.store ??
    new MemoryEventStore({
      storeId: opts.storeId ?? 'S',
      deviceId,
      now: () => clock.now,
      newId: () => `${deviceId}-ev${++n}`,
    });
  let k = 0;
  const kilo = createKilo({
    store,
    clock: () => clock.now,
    actor: 'u1',
    role: 'manager',
    deviceId,
    newId: () => `${deviceId}-id${++k}`,
    signer: opts.signer ?? new SimulatedSigner(`pilot-${deviceId}`),
    auditVerifier: simVerifier,
  });
  return { kilo, store, clock };
}

/** Loads a pilot dataset through the real commands on a new register. */
export async function loadPilotRegister(
  file: 'pilot_bulk.json' | 'pilot_greengrocer.json',
  deviceId = 'A',
  opts: { realSignature?: boolean } = {},
): Promise<Register & { ds: PilotDataset; result: PilotLoadResult }> {
  const ds = readPilot(file);
  const reg = makeRegister(deviceId, {
    ...(opts.realSignature ? { signer: await WebCryptoSigner.generate() } : {}),
  });
  const result = await loadPilotDataset(reg.kilo, ds, {
    baseDay: PILOT_BASE_DAY,
    setClock: (iso) => {
      reg.clock.now = iso;
    },
    store: reg.store,
  });
  return { ...reg, ds, result };
}

/** Per-lot sold lines recomputed from the raw sale events (independent of the lot index). */
export function soldLinesByLot(events: KiloEvent[]): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const e of events) {
    if (e.type !== 'sale.completed') continue;
    const sale = e.payload.sale;
    for (const line of sale.lines)
      for (const a of line.allocations) {
        let m = out.get(a.lotId);
        if (!m) out.set(a.lotId, (m = new Map()));
        const key = `${sale.id}|${line.id}`;
        m.set(key, (m.get(key) ?? 0) + a.quantity);
      }
  }
  return out;
}
