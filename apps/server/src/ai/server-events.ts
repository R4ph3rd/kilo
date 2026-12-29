// FISCAL: the server's own append-only, hash-chained event chain (device id `kilo-server`). Only
// the AI image events and, in embedded mode, the first store settings and manager (K-PLT-156) are
// written here. They are unsigned and are neither tickets nor closures.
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
  | 'product.image_generated'
  | 'offer.image_generated'
  | 'storefront.ai_settings_set'
  | 'settings.changed'
  | 'user.created';

export type ServerEventDraft = {
  [T in ServerEventType]: { type: T; payload: EventPayloads[T] };
}[ServerEventType];

export async function appendServerEvent<T extends ServerEventType>(
  repo: ServerEventRepository,
  storeId: string,
  type: T,
  payload: EventPayloads[T],
  now: () => number,
): Promise<KiloEvent> {
  const draft = { type, payload } as ServerEventDraft;
  return repo.withDeviceLock(storeId, SERVER_DEVICE_ID, async () => {
    const [event] = await appendLocked(repo, storeId, [draft], now);
    return event!;
  });
}

/**
 * Chains and stores the drafts in one write (all or nothing). The caller must hold the device lock
 * of `SERVER_DEVICE_ID`.
 */
export async function appendLocked(
  repo: ServerEventRepository,
  storeId: string,
  drafts: ServerEventDraft[],
  now: () => number,
): Promise<KiloEvent[]> {
  const last = (await repo.deviceEvents(storeId, SERVER_DEVICE_ID)).at(-1);
  let seq = last?.seq ?? 0;
  let prevHash = last?.hash ?? GENESIS_HASH;
  // Latest write wins by (time, id): keep the chain's times strictly increasing.
  let at = last ? Date.parse(last.at) : 0;
  const events: KiloEvent[] = [];
  for (const draft of drafts) {
    at = Math.max(now(), at + 1);
    seq += 1;
    const unhashed = {
      id: randomUUID(),
      storeId,
      deviceId: SERVER_DEVICE_ID,
      seq,
      at: new Date(at).toISOString(),
      actor: SERVER_DEVICE_ID,
      type: draft.type,
      payload: draft.payload,
    } as UnhashedEvent;
    const event = {
      ...unhashed,
      prevHash,
      hash: await hashEvent(prevHash, unhashed),
    } as KiloEvent;
    const problem = validateEventShape(event);
    if (problem) throw new Error(`Invalid server event: ${problem}`);
    events.push(event);
    prevHash = event.hash;
  }
  await repo.addAll(storeId, events);
  return events;
}
