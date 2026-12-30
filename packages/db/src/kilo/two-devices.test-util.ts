import type { KiloEvent } from '@kilo/core';
import { SimulatedSigner } from '@kilo/core';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo, type Kilo } from './commands.js';

/**
 * A device of one store, for offline scenarios. Events are stamped from `startSecond` on
 * 2026-01-01, so that a test chooses which device's clock is behind.
 */
export function device(id: string, startSecond: number) {
  let n = 0;
  let t = startSecond;
  let k = 0;
  const store = new MemoryEventStore({
    storeId: 'S',
    deviceId: id,
    now: () => new Date(Date.UTC(2026, 0, 1, 8, 0, t++)).toISOString(),
    newId: () => `${id}-ev${++n}`,
  });
  const make = (): Kilo =>
    createKilo({
      store,
      clock: () => '2026-01-05T09:00:00.000Z',
      actor: `user-${id}`,
      role: 'manager',
      deviceId: id,
      signer: new SimulatedSigner(id),
      newId: () => `${id}-id${++k}`,
    });
  return { id, kilo: make(), store, make };
}

export type Device = ReturnType<typeof device>;

export async function pull(to: Device, ...from: Device[]): Promise<void> {
  for (const d of from)
    await to.store.importRemote(JSON.parse(JSON.stringify(await d.store.all())) as KiloEvent[]);
}

export async function sync(...devices: Device[]): Promise<void> {
  for (const d of devices) await pull(d, ...devices.filter((x) => x !== d));
}

export function permutations<T>(items: T[]): T[][] {
  if (items.length < 2) return [items];
  return items.flatMap((x, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [x, ...rest]),
  );
}
