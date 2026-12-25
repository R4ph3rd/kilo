// K-PLT-138: write buffer behind `ChainedEventStore.batch`. The events are built (ids, seq, hash
// chain) exactly as without it; only their storage is grouped: they stay in memory and go to the
// real backend in a few large atomic `addMany` writes, in append order.
import type { KiloEvent, KiloEventType } from '@kilo/core';
import type { BackendAddResult, EventBackend, ProjectionSnapshot } from './event-store.js';

/** Events held before an intermediate flush (always between two appends, never inside one). */
export const BATCH_FLUSH_EVERY = 2_000;

export class BatchBackend implements EventBackend {
  /** Every event added during the batch, flushed or not, in append order. */
  private readonly log: KiloEvent[] = [];
  private flushed = 0;
  private readonly ids = new Map<string, KiloEvent>();
  private readonly slots = new Map<string, KiloEvent>();
  private readonly lastByDevice = new Map<string, KiloEvent | undefined>();
  private failure: unknown;

  /**
   * `cursorBase` is the first of the cursors this batch hands out: they count buffered events,
   * which the real backend cannot number before they are stored.
   */
  constructor(
    private readonly base: EventBackend,
    readonly cursorBase: number,
  ) {}

  get count(): number {
    return this.log.length;
  }

  private slot(deviceId: string, seq: number): string {
    return `${deviceId}#${seq}`;
  }

  /** After a failed flush the chain in memory is ahead of the log: nothing more is accepted. */
  private assertUsable(): void {
    if (this.failure !== undefined) throw new Error('batch write failed', { cause: this.failure });
  }

  private async refusal(event: KiloEvent): Promise<BackendAddResult | null> {
    if (this.ids.has(event.id)) return 'duplicate';
    if (this.slots.has(this.slot(event.deviceId, event.seq))) return 'conflict';
    return null;
  }

  private async hold(event: KiloEvent): Promise<void> {
    const stored = structuredClone(event);
    const last = await this.lastRef(stored.deviceId);
    this.log.push(stored);
    this.ids.set(stored.id, stored);
    this.slots.set(this.slot(stored.deviceId, stored.seq), stored);
    if (!last || stored.seq > last.seq) this.lastByDevice.set(stored.deviceId, stored);
  }

  async add(event: KiloEvent): Promise<BackendAddResult> {
    return this.addMany([event]);
  }

  async addMany(events: KiloEvent[]): Promise<BackendAddResult> {
    this.assertUsable();
    // All or nothing: check the whole group (also against itself) before holding any of it.
    const ids = new Set<string>();
    const slots = new Set<string>();
    for (const e of events) {
      const slot = this.slot(e.deviceId, e.seq);
      const res =
        (await this.refusal(e)) ?? (ids.has(e.id) ? 'duplicate' : slots.has(slot) && 'conflict');
      if (res) return res;
      ids.add(e.id);
      slots.add(slot);
    }
    for (const e of events) await this.hold(e);
    if (this.log.length - this.flushed >= BATCH_FLUSH_EVERY) await this.flush();
    return 'added';
  }

  /**
   * One atomic write of the held events. A conflict with another writer of the same database
   * (which the real backend checks here) loses the held events and ends the batch with an error.
   */
  async flush(): Promise<void> {
    this.assertUsable();
    const pending = this.log.slice(this.flushed);
    if (pending.length === 0) return;
    try {
      const res = await this.base.addMany(pending);
      if (res !== 'added') throw new Error(`Append refused by backend: ${res}`);
    } catch (err) {
      this.failure = err;
      throw err;
    }
    this.flushed = this.log.length;
  }

  private held(): KiloEvent[] {
    return this.log.slice(this.flushed);
  }

  async all(): Promise<KiloEvent[]> {
    return [...(await this.base.all()), ...structuredClone(this.held())];
  }

  async since(cursor: number): Promise<{ events: KiloEvent[]; cursor: number }> {
    let events: KiloEvent[];
    if (cursor >= this.cursorBase) {
      events = structuredClone(this.log.slice(cursor - this.cursorBase));
    } else {
      const stored = this.base.since
        ? (await this.base.since(cursor)).events
        : (await this.base.all()).slice(cursor);
      events = [...stored, ...structuredClone(this.held())];
    }
    return { events, cursor: this.cursorBase + this.log.length };
  }

  private async lastRef(deviceId: string): Promise<KiloEvent | undefined> {
    if (!this.lastByDevice.has(deviceId)) {
      this.lastByDevice.set(deviceId, await this.base.lastOf(deviceId));
    }
    return this.lastByDevice.get(deviceId);
  }

  async lastOf(deviceId: string): Promise<KiloEvent | undefined> {
    return structuredClone(await this.lastRef(deviceId));
  }

  async byId(id: string): Promise<KiloEvent | undefined> {
    const held = this.ids.get(id);
    if (held) return structuredClone(held);
    if (this.base.byId) return this.base.byId(id);
    return (await this.base.all()).find((e) => e.id === id);
  }

  async atSeq(deviceId: string, seq: number): Promise<KiloEvent | undefined> {
    const held = this.slots.get(this.slot(deviceId, seq));
    if (held) return structuredClone(held);
    if (this.base.atSeq) return this.base.atSeq(deviceId, seq);
    return (await this.base.all()).find((e) => e.deviceId === deviceId && e.seq === seq);
  }

  /** Stored events only: this is what sync pushes, and an event not yet durable must not leave. */
  async ofDevice(deviceId: string, afterSeq: number): Promise<KiloEvent[]> {
    if (this.base.ofDevice) return this.base.ofDevice(deviceId, afterSeq);
    return (await this.base.all())
      .filter((e) => e.deviceId === deviceId && e.seq > afterSeq)
      .sort((a, b) => a.seq - b.seq);
  }

  async byType<T extends KiloEventType>(type: T): Promise<Extract<KiloEvent, { type: T }>[]> {
    const stored = this.base.byType
      ? await this.base.byType(type)
      : (await this.base.all()).filter(
          (e): e is Extract<KiloEvent, { type: T }> => e.type === type,
        );
    const held = this.held().filter((e): e is Extract<KiloEvent, { type: T }> => e.type === type);
    return [...stored, ...structuredClone(held)];
  }

  loadProjection(): Promise<ProjectionSnapshot | undefined> {
    return this.base.loadProjection?.() ?? Promise.resolve(undefined);
  }

  /** A projection cached now would point at batch cursors: it is not kept. */
  async saveProjection(): Promise<void> {}
}
