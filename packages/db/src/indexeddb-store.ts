import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { KiloEvent, KiloEventType } from '@kilo/core';
import {
  ChainedEventStore,
  type BackendAddResult,
  type EventBackend,
  type EventStoreConfig,
  type ProjectionSnapshot,
} from './event-store.js';

interface KiloDbSchema extends DBSchema {
  events: {
    key: number;
    value: KiloEvent;
    indexes: { id: string; device_seq: [string, number]; type: string };
  };
  meta: { key: string; value: string };
  projection: { key: string; value: ProjectionSnapshot };
}

export type KiloIdb = IDBPDatabase<KiloDbSchema>;

export function openKiloDb(name = 'kilo-events'): Promise<KiloIdb> {
  return openDB<KiloDbSchema>(name, 3, {
    upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        const store = db.createObjectStore('events', { autoIncrement: true });
        store.createIndex('id', 'id', { unique: true });
        store.createIndex('device_seq', ['deviceId', 'seq'], { unique: true });
      }
      if (oldVersion < 2) db.createObjectStore('meta');
      // v3 is additive: an index on type (the browser fills it from the existing events) and a
      // store for the projection cache. No event is touched.
      if (oldVersion < 3) {
        tx.objectStore('events').createIndex('type', 'type');
        db.createObjectStore('projection');
      }
    },
  });
}

export class IndexedDbBackend implements EventBackend {
  constructor(private readonly db: KiloIdb) {}

  async add(event: KiloEvent): Promise<BackendAddResult> {
    const tx = this.db.transaction('events', 'readwrite');
    const store = tx.objectStore('events');
    if (await store.index('id').get(event.id)) {
      await tx.done;
      return 'duplicate';
    }
    if (await store.index('device_seq').get([event.deviceId, event.seq])) {
      await tx.done;
      return 'conflict';
    }
    await store.add(event);
    await tx.done;
    return 'added';
  }

  /**
   * One IndexedDB transaction for the whole batch: it commits entirely or aborts entirely.
   * K-PLT-138: the adds are queued together (one round trip each was most of a bulk load); the
   * unique indexes refuse a duplicate id or a taken (device, seq), which aborts the transaction.
   */
  async addMany(events: KiloEvent[]): Promise<BackendAddResult> {
    const tx = this.db.transaction('events', 'readwrite');
    const done = tx.done;
    const requests: Promise<unknown>[] = [done];
    try {
      for (const event of events) requests.push(tx.store.add(event));
      await Promise.all(requests);
      return 'added';
    } catch (err) {
      try {
        tx.abort();
      } catch {
        // already finished or aborted
      }
      await Promise.allSettled([done, ...requests]);
      if ((err as { name?: unknown } | null)?.name !== 'ConstraintError') throw err;
      const refused = await this.refusalOf(events);
      if (refused === null) throw err;
      return refused;
    }
  }

  /** Why an aborted batch was refused: the first event that is stored, or repeats in the batch. */
  private async refusalOf(events: KiloEvent[]): Promise<BackendAddResult | null> {
    const ids = new Set<string>();
    const slots = new Set<string>();
    for (const event of events) {
      const slot = `${event.deviceId}#${event.seq}`;
      if (ids.has(event.id) || (await this.byId(event.id))) return 'duplicate';
      if (slots.has(slot) || (await this.atSeq(event.deviceId, event.seq))) return 'conflict';
      ids.add(event.id);
      slots.add(slot);
    }
    return null;
  }

  all(): Promise<KiloEvent[]> {
    return this.db.getAll('events');
  }

  /**
   * The cursor is the last auto-increment key read (0 at the start). A key range makes the cost
   * proportional to the new events, not to the log.
   */
  async since(cursor: number): Promise<{ events: KiloEvent[]; cursor: number }> {
    const store = this.db.transaction('events').store;
    const events: KiloEvent[] = [];
    let last = cursor;
    let c = await store.openCursor(IDBKeyRange.lowerBound(cursor, true));
    while (c) {
      events.push(c.value);
      last = c.key;
      c = await c.continue();
    }
    return { events, cursor: last };
  }

  /** The key of the newest event (0 on an empty log): one read, whatever the log size. */
  async endCursor(): Promise<number> {
    const last = await this.db.transaction('events').store.openKeyCursor(null, 'prev');
    return last?.key ?? 0;
  }

  async byType<T extends KiloEventType>(type: T): Promise<Extract<KiloEvent, { type: T }>[]> {
    return (await this.db.getAllFromIndex('events', 'type', type)) as Extract<
      KiloEvent,
      { type: T }
    >[];
  }

  loadProjection(): Promise<ProjectionSnapshot | undefined> {
    return this.db.get('projection', 'current');
  }

  async saveProjection(snapshot: ProjectionSnapshot): Promise<void> {
    await this.db.put('projection', snapshot, 'current');
  }

  byId(id: string): Promise<KiloEvent | undefined> {
    return this.db.getFromIndex('events', 'id', id);
  }

  atSeq(deviceId: string, seq: number): Promise<KiloEvent | undefined> {
    return this.db.getFromIndex('events', 'device_seq', [deviceId, seq]);
  }

  ofDevice(deviceId: string, afterSeq: number): Promise<KiloEvent[]> {
    return this.db.getAllFromIndex(
      'events',
      'device_seq',
      IDBKeyRange.bound([deviceId, afterSeq + 1], [deviceId, Number.MAX_SAFE_INTEGER]),
    );
  }

  getMeta(key: string): Promise<string | undefined> {
    return this.db.get('meta', key);
  }

  async saveMeta(key: string, value: string): Promise<void> {
    await this.db.put('meta', value, key);
  }

  async lastOf(deviceId: string): Promise<KiloEvent | undefined> {
    const range = IDBKeyRange.bound([deviceId, 0], [deviceId, Number.MAX_SAFE_INTEGER]);
    const cursor = await this.db
      .transaction('events')
      .store.index('device_seq')
      .openCursor(range, 'prev');
    return cursor?.value;
  }
}

export class IndexedDbEventStore extends ChainedEventStore {
  constructor(db: KiloIdb, config: EventStoreConfig) {
    super(new IndexedDbBackend(db), config);
  }
}
