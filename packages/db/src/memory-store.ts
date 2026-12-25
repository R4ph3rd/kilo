import {
  ChainedEventStore,
  type BackendAddResult,
  type EventBackend,
  type EventStoreConfig,
  type ProjectionSnapshot,
} from './event-store.js';
import type { KiloEvent, KiloEventType } from '@kilo/core';

export class MemoryBackend implements EventBackend {
  /** Exposed for tamper tests only. */
  readonly events: KiloEvent[] = [];
  private readonly ids = new Map<string, KiloEvent>();
  private readonly slots = new Map<string, KiloEvent>();
  private readonly last = new Map<string, KiloEvent>();

  async add(event: KiloEvent): Promise<BackendAddResult> {
    if (this.ids.has(event.id)) return 'duplicate';
    const slot = `${event.deviceId}#${event.seq}`;
    if (this.slots.has(slot)) return 'conflict';
    const stored = structuredClone(event);
    this.ids.set(stored.id, stored);
    this.slots.set(slot, stored);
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
  private projection: ProjectionSnapshot | undefined;

  async loadProjection(): Promise<ProjectionSnapshot | undefined> {
    return this.projection && structuredClone(this.projection);
  }

  async saveProjection(snapshot: ProjectionSnapshot): Promise<void> {
    this.projection = structuredClone(snapshot);
  }

  async getMeta(key: string): Promise<string | undefined> {
    return this.meta.get(key);
  }

  async saveMeta(key: string, value: string): Promise<void> {
    this.meta.set(key, value);
  }

  async all(): Promise<KiloEvent[]> {
    return structuredClone(this.events);
  }

  async since(cursor: number): Promise<{ events: KiloEvent[]; cursor: number }> {
    return { events: structuredClone(this.events.slice(cursor)), cursor: this.events.length };
  }

  async endCursor(): Promise<number> {
    return this.events.length;
  }

  async byId(id: string): Promise<KiloEvent | undefined> {
    const e = this.ids.get(id);
    return e && structuredClone(e);
  }

  async atSeq(deviceId: string, seq: number): Promise<KiloEvent | undefined> {
    const e = this.slots.get(`${deviceId}#${seq}`);
    return e && structuredClone(e);
  }

  async ofDevice(deviceId: string, afterSeq: number): Promise<KiloEvent[]> {
    const lastSeq = this.last.get(deviceId)?.seq ?? 0;
    const out: KiloEvent[] = [];
    for (let seq = afterSeq + 1; seq <= lastSeq; seq++) {
      const e = this.slots.get(`${deviceId}#${seq}`);
      if (e) out.push(structuredClone(e));
    }
    return out;
  }

  async byType<T extends KiloEventType>(type: T): Promise<Extract<KiloEvent, { type: T }>[]> {
    return structuredClone(this.events.filter((e) => e.type === type)) as Extract<
      KiloEvent,
      { type: T }
    >[];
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
