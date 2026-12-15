import {
  ChainedEventStore,
  type BackendAddResult,
  type EventBackend,
  type EventStoreConfig,
} from './event-store.js';
import type { KiloEvent } from '@kilo/core';

export class MemoryBackend implements EventBackend {
  /** Exposed for tamper tests only. */
  readonly events: KiloEvent[] = [];
  private readonly ids = new Set<string>();
  private readonly slots = new Set<string>();
  private readonly last = new Map<string, KiloEvent>();

  async add(event: KiloEvent): Promise<BackendAddResult> {
    if (this.ids.has(event.id)) return 'duplicate';
    const slot = `${event.deviceId}#${event.seq}`;
    if (this.slots.has(slot)) return 'conflict';
    this.ids.add(event.id);
    this.slots.add(slot);
    const stored = structuredClone(event);
    this.events.push(stored);
    const prev = this.last.get(stored.deviceId);
    if (!prev || stored.seq > prev.seq) this.last.set(stored.deviceId, stored);
    return 'added';
  }

  /**
   * All or nothing: if any event is refused (or `add` throws), every event of the batch
   * already stored is rolled back and the first refusal is returned.
   */
  async addMany(events: KiloEvent[]): Promise<BackendAddResult> {
    const before = this.events.length;
    try {
      for (const event of events) {
        const res = await this.add(event);
        if (res !== 'added') {
          this.rollback(before);
          return res;
        }
      }
      return 'added';
    } catch (err) {
      this.rollback(before);
      throw err;
    }
  }

  /** Undo the adds made since `length` (failed batch only; never reachable from the app). */
  private rollback(length: number): void {
    const removed = this.events.splice(length);
    for (const e of removed) {
      this.ids.delete(e.id);
      this.slots.delete(`${e.deviceId}#${e.seq}`);
    }
    this.last.clear();
    for (const e of this.events) {
      const prev = this.last.get(e.deviceId);
      if (!prev || e.seq > prev.seq) this.last.set(e.deviceId, e);
    }
  }

  private readonly meta = new Map<string, string>();

  async getMeta(key: string): Promise<string | undefined> {
    return this.meta.get(key);
  }

  async saveMeta(key: string, value: string): Promise<void> {
    this.meta.set(key, value);
  }

  async all(): Promise<KiloEvent[]> {
    return structuredClone(this.events);
  }

  async lastOf(deviceId: string): Promise<KiloEvent | undefined> {
    const best = this.last.get(deviceId);
    return best && structuredClone(best);
  }
}

export class MemoryEventStore extends ChainedEventStore {
  constructor(
    config: EventStoreConfig,
    readonly memory: MemoryBackend = new MemoryBackend(),
  ) {
    super(memory, config);
  }
}
