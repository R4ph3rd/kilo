import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { KiloEvent } from '@kilo/core';
import {
  ChainedEventStore,
  type BackendAddResult,
  type EventBackend,
  type EventStoreConfig,
} from './event-store.js';

interface KiloDbSchema extends DBSchema {
  events: {
    key: number;
    value: KiloEvent;
    indexes: { id: string; device_seq: [string, number] };
  };
  meta: { key: string; value: string };
}

export type KiloIdb = IDBPDatabase<KiloDbSchema>;

export function openKiloDb(name = 'kilo-events'): Promise<KiloIdb> {
  return openDB<KiloDbSchema>(name, 2, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const store = db.createObjectStore('events', { autoIncrement: true });
        store.createIndex('id', 'id', { unique: true });
        store.createIndex('device_seq', ['deviceId', 'seq'], { unique: true });
      }
      if (oldVersion < 2) db.createObjectStore('meta');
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

  /** One IndexedDB transaction for the whole batch: it commits entirely or aborts entirely. */
  async addMany(events: KiloEvent[]): Promise<BackendAddResult> {
    const tx = this.db.transaction('events', 'readwrite');
    const store = tx.objectStore('events');
    const finished = tx.done.then(
      () => undefined,
      () => undefined,
    );
    const abort = async (result: BackendAddResult): Promise<BackendAddResult> => {
      tx.abort();
      await finished;
      return result;
    };
    try {
      for (const event of events) {
        if (await store.index('id').get(event.id)) return await abort('duplicate');
        if (await store.index('device_seq').get([event.deviceId, event.seq])) {
          return await abort('conflict');
        }
        await store.add(event);
      }
      await tx.done;
      return 'added';
    } catch (err) {
      try {
        tx.abort();
      } catch {
        // already finished or aborted
      }
      await finished;
      throw err;
    }
  }

  all(): Promise<KiloEvent[]> {
    return this.db.getAll('events');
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
