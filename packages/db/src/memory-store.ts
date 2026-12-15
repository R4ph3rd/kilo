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
    this.events.push(event);
    const prev = this.last.get(event.deviceId);
    if (!prev || event.seq > prev.seq) this.last.set(event.deviceId, event);
    return 'added';
  }

  async all(): Promise<KiloEvent[]> {
    return this.events.slice();
  }

  async lastOf(deviceId: string): Promise<KiloEvent | undefined> {
    return this.last.get(deviceId);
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
