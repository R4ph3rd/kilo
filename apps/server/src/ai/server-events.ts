// FISCAL: the server's own append-only, hash-chained event chain (device id `kilo-server`). Only
// the AI image events are written here. They are unsigned and are neither tickets nor closures.
import { randomUUID } from 'node:crypto';
import {
  GENESIS_HASH,
  SERVER_DEVICE_ID,
  hashEvent,
  validateEventShape,
  type EventPayloads,
  type KiloEvent,
  type UnhashedEvent,
} from '@kilo/core';
import type { ServerEventRepository } from './../repository.js';

export type ServerEventType =
  'product.image_generated' | 'offer.image_generated' | 'storefront.ai_settings_set';

export async function appendServerEvent<T extends ServerEventType>(
  repo: ServerEventRepository,
  storeId: string,
  type: T,
  payload: EventPayloads[T],
  now: () => number,
): Promise<KiloEvent> {
  return repo.withDeviceLock(storeId, SERVER_DEVICE_ID, async () => {
    const last = (await repo.deviceEvents(storeId, SERVER_DEVICE_ID)).at(-1);
    // Latest write wins by (time, id): keep the chain's times strictly increasing.
    const at = Math.max(now(), last ? Date.parse(last.at) + 1 : 0);
    const unhashed = {
      id: randomUUID(),
      storeId,
      deviceId: SERVER_DEVICE_ID,
      seq: (last?.seq ?? 0) + 1,
      at: new Date(at).toISOString(),
      actor: SERVER_DEVICE_ID,
      type,
      payload,
    } as UnhashedEvent;
    const prevHash = last?.hash ?? GENESIS_HASH;
    const event = {
      ...unhashed,
      prevHash,
      hash: await hashEvent(prevHash, unhashed),
    } as KiloEvent;
    const problem = validateEventShape(event);
    if (problem) throw new Error(`Invalid server event: ${problem}`);
    await repo.addAll(storeId, [event]);
    return event;
  });
}
