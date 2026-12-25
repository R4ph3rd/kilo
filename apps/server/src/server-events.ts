// FISCAL: events written by the server itself (M9: `order.placed`, `customer.*`, cancellation by
// the customer). They form their own hash chain under a reserved device id, appended under that
// device's lock and validated by the same ingest checks as a register push. Never signed: they
// are not tickets nor closures.
import { randomUUID } from 'node:crypto';
import { GENESIS_HASH, hashEvent, type EventDraft, type UnhashedEvent } from '@kilo/core';
import { ingestEvents } from './ingest.js';
import type { ServerEventRepository } from './repository.js';

/** Reserved: no register may pair, push or be paired under this id. */
export const SERVER_DEVICE_ID = 'kilo-server';

export type AppendServerEvents = (drafts: EventDraft[]) => Promise<void>;

/**
 * Runs `task` holding the server chain lock, so its checks and the events it appends are atomic
 * against every other server-originated write (and, on PostgreSQL, other server processes).
 */
export function withServerChain<T>(
  repo: ServerEventRepository,
  storeId: string,
  now: () => number,
  task: (append: AppendServerEvents) => Promise<T>,
): Promise<T> {
  return repo.withDeviceLock(storeId, SERVER_DEVICE_ID, () =>
    task(async (drafts) => {
      const last = await repo.lastOfDevice(storeId, SERVER_DEVICE_ID);
      let prevHash = last?.hash ?? GENESIS_HASH;
      let seq = last?.seq ?? 0;
      const events = [];
      for (const draft of drafts) {
        const unhashed = {
          id: randomUUID(),
          storeId,
          deviceId: SERVER_DEVICE_ID,
          seq: ++seq,
          at: new Date(now()).toISOString(),
          actor: draft.actor,
          type: draft.type,
          payload: draft.payload,
        } as UnhashedEvent;
        const hash = await hashEvent(prevHash, unhashed);
        events.push({ ...unhashed, prevHash, hash });
        prevHash = hash;
      }
      const result = await ingestEvents(repo, storeId, SERVER_DEVICE_ID, events);
      if (!result.ok) throw new Error(`server event refused: ${result.reason}`);
    }),
  );
}
