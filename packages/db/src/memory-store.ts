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

  async since(cursor: number): Promise<{ events: KiloEvent[]; cursor: number }> {
    return { events: structuredClone(this.events.slice(cursor)), cursor: this.events.length };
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
