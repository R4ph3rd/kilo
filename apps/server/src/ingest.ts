import {
  computeEventHash,
  GENESIS_HASH,
  SERVER_DEVICE_ID,
  validateEventShape,
  type KiloEvent,
  type KiloEventType,
} from '@kilo/core';
import type { ServerEventRepository } from './repository.js';

export type IngestResult =
  | {
      ok: true;
      accepted: number;
      duplicates: number;
      cursor: number;
      /** The events this call stored (duplicates excluded). */
      added: KiloEvent[];
    }
  | { ok: false; status: 400 | 409; error: string; index: number; seq?: number; reason: string };

/**
 * Written by the server only (K-PLT-140, decision P2): a pushed one is refused, so that a device
 * cannot publish an image labelled as generated or change the generation settings.
 */
export const SERVER_ONLY_EVENT_TYPES: ReadonlySet<KiloEventType> = new Set<KiloEventType>([
  'product.image_generated',
  'offer.image_generated',
  'storefront.ai_settings_set',
]);

/**
 * Validate and append a batch from one device. All-or-nothing, so a retry is always safe.
 * Gaps in the device chain are accepted (events in transit); forks are refused.
 */
export async function ingestEvents(
  repo: ServerEventRepository,
  storeId: string,
  deviceId: string,
  raw: unknown[],
): Promise<IngestResult> {
  const bad = (index: number, reason: string, seq?: number): IngestResult => ({
    ok: false,
    status: 400,
    error: 'invalid_event',
    index,
    reason,
    ...(seq === undefined ? {} : { seq }),
  });
  const conflict = (index: number, reason: string, seq: number): IngestResult => ({
    ok: false,
    status: 409,
    error: 'chain_conflict',
    index,
    seq,
    reason,
  });

  // Overlay of the batch itself, so events can chain to each other.
  const stagedIds = new Map<string, KiloEvent>();
  const stagedSlots = new Map<string, KiloEvent>();
  const toAdd: KiloEvent[] = [];
  let duplicates = 0;

  for (let index = 0; index < raw.length; index++) {
    const value = raw[index];
    const malformed = validateEventShape(value);
    if (malformed) return bad(index, `malformed event: ${malformed}`);
    const event = value as KiloEvent;
    if (event.storeId !== storeId) return bad(index, 'foreign store');
    if (event.deviceId !== deviceId)
      return bad(index, 'event is not from the authenticated device');
    if (event.deviceId === SERVER_DEVICE_ID) return bad(index, 'reserved device id');
    if (SERVER_ONLY_EVENT_TYPES.has(event.type))
      return bad(index, `${event.type} is written by the server only`);
    let computed: string;
    try {
      computed = await computeEventHash(event);
    } catch {
      return bad(index, 'malformed event: payload is not canonical JSON');
    }
    if (computed !== event.hash) return bad(index, 'hash mismatch');

    const known = stagedIds.get(event.id) ?? (await repo.byId(storeId, event.id));
    if (known) {
      if (known.hash !== event.hash || known.seq !== event.seq || known.deviceId !== deviceId) {
        return conflict(index, 'event id already stored with different content', event.seq);
      }
      duplicates++;
      continue;
    }
    const slot = `${event.seq}`;
    const atSlot = stagedSlots.get(slot) ?? (await repo.bySlot(storeId, deviceId, event.seq));
    if (atSlot) return conflict(index, 'fork: another event holds this seq', event.seq);
    if (event.seq === 1 && event.prevHash !== GENESIS_HASH) {
      return bad(index, 'first event does not link to genesis', event.seq);
    }
    const prev =
      stagedSlots.get(`${event.seq - 1}`) ?? (await repo.bySlot(storeId, deviceId, event.seq - 1));
    if (prev && prev.hash !== event.prevHash) {
      return conflict(index, 'prevHash contradicts stored predecessor', event.seq);
    }
    const next =
      stagedSlots.get(`${event.seq + 1}`) ?? (await repo.bySlot(storeId, deviceId, event.seq + 1));
    if (next && next.prevHash !== event.hash) {
      return conflict(index, 'hash contradicts stored successor', event.seq);
    }
    stagedIds.set(event.id, event);
    stagedSlots.set(slot, event);
    toAdd.push(event);
  }

  if (toAdd.length > 0) await repo.addAll(storeId, toAdd);
  return {
    ok: true,
    accepted: toAdd.length,
    duplicates,
    cursor: await repo.head(storeId),
    added: toAdd,
  };
}
