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

  async add(event: KiloEvent): Promise<BackendAddResult> {
    if (this.ids.has(event.id)) return 'duplicate';
    const slot = `${event.deviceId}#${event.seq}`;
    if (this.slots.has(slot)) return 'conflict';
    this.ids.add(event.id);
    this.slots.add(slot);
    this.events.push(event);
    return 'added';
  }

  async all(): Promise<KiloEvent[]> {
    return this.events.slice();
  }

  async lastOf(deviceId: string): Promise<KiloEvent | undefined> {
    let best: KiloEvent | undefined;
    for (const e of this.events) {
      if (e.deviceId === deviceId && (!best || e.seq > best.seq)) best = e;
    }
    return best;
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
