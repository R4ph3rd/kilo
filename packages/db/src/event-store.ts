import {
  computeEventHash,
  GENESIS_HASH,
  hashEvent,
  newId,
  validateEventPayload,
  validateEventShape,
  type EventDraft,
  type KiloEvent,
  type KiloEventType,
  type UnhashedEvent,
} from '@kilo/core';

export { validateEventShape };

export type VerifyResult = { ok: true } | { ok: false; brokenAt: number; reason: string };

export interface ImportResult {
  imported: number;
  duplicates: number;
  rejected: { id: string; reason: string }[];
}

export interface StoreChange {
  kind: 'append' | 'import';
  count: number;
}

export type StoreListener = (change: StoreChange) => void;

export interface StoreHead {
  seq: number;
  hash: string;
}

/**
 * Append-only, hash-chained event log (invariants 1 and 10).
 * Deliberately exposes no update or delete method.
 */
export interface EventStore {
  /** Id of this device's chain (absent on minimal test doubles). */
  readonly deviceId?: string;
  append(draft: EventDraft): Promise<KiloEvent>;
  appendMany(drafts: EventDraft[]): Promise<KiloEvent[]>;
  all(): Promise<KiloEvent[]>;
  /** Own events with seq > afterSeq, ascending, read through an index (no log scan). */
  ownAfter(afterSeq: number): Promise<KiloEvent[]>;
  /** Events stored after `cursor` (an opaque count; start at 0). */
  since(cursor: number): Promise<{ events: KiloEvent[]; cursor: number }>;
  byType<T extends KiloEventType>(type: T): Promise<Extract<KiloEvent, { type: T }>[]>;
  /** Head of this device's own chain. */
  head(): Promise<StoreHead>;
  verify(): Promise<VerifyResult>;
  /** Idempotent by event id. Remote events live in their device's own chain. */
  importRemote(events: KiloEvent[]): Promise<ImportResult>;
  /**
   * Optional device-local cache of a projection (never part of the log, never synced). `cursor`
   * is the `since` cursor the projection had reached. Absent on stores that cannot keep one.
   */
  loadProjection?(): Promise<ProjectionSnapshot | undefined>;
  saveProjection?(snapshot: ProjectionSnapshot): Promise<void>;
  /** Device-local metadata (sync cursors). Never part of the event log and never synced. */
  getMeta(key: string): Promise<string | undefined>;
  saveMeta(key: string, value: string): Promise<void>;
  /**
   * Notified after a successful append, appendMany or importRemote (import only when at
   * least one event was imported). Listener errors never affect writes. Returns an unsubscribe.
   */
  subscribe(listener: StoreListener): () => void;
}

export interface ProjectionSnapshot {
  version: string;
  cursor: number;
  data: unknown;
}

export interface EventStoreConfig {
  storeId: string;
  deviceId: string;
  now?: () => string;
  newId?: () => string;
}

export type BackendAddResult = 'added' | 'duplicate' | 'conflict';

/** Storage primitive. Insertion-ordered, add-only. */
export interface EventBackend {
  add(event: KiloEvent): Promise<BackendAddResult>;
  /** Atomic: stores every event or none (a refusal or failure leaves the log untouched). */
  addMany(events: KiloEvent[]): Promise<BackendAddResult>;
  all(): Promise<KiloEvent[]>;
  lastOf(deviceId: string): Promise<KiloEvent | undefined>;
  /**
   * Optional: events after the first `cursor` ones (insertion order), without copying the
   * whole log. `cursor` is the count returned by the previous call (start at 0); the returned
   * events and cursor are consistent with each other.
   */
  since?(cursor: number): Promise<{ events: KiloEvent[]; cursor: number }>;
  /** Optional indexed lookups; the store falls back to `all()` when absent. */
  byId?(id: string): Promise<KiloEvent | undefined>;
  atSeq?(deviceId: string, seq: number): Promise<KiloEvent | undefined>;
  /** Events of one device with seq > afterSeq, ascending (chains without gaps, i.e. the local one). */
  ofDevice?(deviceId: string, afterSeq: number): Promise<KiloEvent[]>;
  byType?<T extends KiloEventType>(type: T): Promise<Extract<KiloEvent, { type: T }>[]>;
  loadProjection?(): Promise<ProjectionSnapshot | undefined>;
  saveProjection?(snapshot: ProjectionSnapshot): Promise<void>;
  /** Optional durable metadata; the store falls back to memory when absent. */
  getMeta?(key: string): Promise<string | undefined>;
  saveMeta?(key: string, value: string): Promise<void>;
}

export class ChainedEventStore implements EventStore {
  private queue: Promise<unknown> = Promise.resolve();
  private readonly now: () => string;
  private readonly metaFallback = new Map<string, string>();
  private readonly makeId: () => string;

  constructor(
    protected readonly backend: EventBackend,
    protected readonly config: EventStoreConfig,
  ) {
    this.now = config.now ?? (() => new Date().toISOString());
    this.makeId = config.newId ?? newId;
  }

  get deviceId(): string {
    return this.config.deviceId;
  }

  private readonly listeners = new Set<StoreListener>();

  subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(change: StoreChange): void {
    for (const l of [...this.listeners]) {
      try {
        const r = l(change) as unknown;
        if (r && typeof (r as Promise<unknown>).catch === 'function') {
          (r as Promise<unknown>).catch(() => undefined);
        }
      } catch {
        // a faulty listener must never break a write
      }
    }
  }

  /** Serialise all mutations so concurrent callers never fork the chain. */
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  append(draft: EventDraft): Promise<KiloEvent> {
    return this.enqueue(async () => {
      const event = await this.appendOne(draft);
      this.notify({ kind: 'append', count: 1 });
      return event;
    });
  }

  appendMany(drafts: EventDraft[]): Promise<KiloEvent[]> {
    return this.enqueue(async () => {
      if (drafts.length === 0) return [];
      // Build the whole chain in memory, then store it in one atomic backend write.
      const last = await this.backend.lastOf(this.config.deviceId);
      let prevHash = last?.hash ?? GENESIS_HASH;
      let seq = last?.seq ?? 0;
      const out: KiloEvent[] = [];
      for (const d of drafts) {
        const event = await this.build(d, prevHash, ++seq);
        out.push(event);
        prevHash = event.hash;
      }
      const res = await this.backend.addMany(out);
      if (res !== 'added') throw new Error(`Append refused by backend: ${res}`);
      this.notify({ kind: 'append', count: out.length });
      return out;
    });
  }

  private async build(draft: EventDraft, prevHash: string, seq: number): Promise<KiloEvent> {
    const invalid = validateEventPayload(draft.type, draft.payload);
    if (invalid) throw new Error(`Invalid event: ${invalid}`);
    const unhashed = {
      id: this.makeId(),
      storeId: this.config.storeId,
      deviceId: this.config.deviceId,
      seq,
      at: this.now(),
      actor: draft.actor,
      type: draft.type,
      payload: structuredClone(draft.payload),
    } as UnhashedEvent;
    const hash = await hashEvent(prevHash, unhashed);
    return { ...unhashed, prevHash, hash } as KiloEvent;
  }

  private async appendOne(draft: EventDraft): Promise<KiloEvent> {
    const last = await this.backend.lastOf(this.config.deviceId);
    const event = await this.build(draft, last?.hash ?? GENESIS_HASH, (last?.seq ?? 0) + 1);
    const res = await this.backend.add(event);
    if (res !== 'added') throw new Error(`Append refused by backend: ${res}`);
    return event;
  }

  all(): Promise<KiloEvent[]> {
    return this.backend.all();
  }

  async ownAfter(afterSeq: number): Promise<KiloEvent[]> {
    if (this.backend.ofDevice) return this.backend.ofDevice(this.config.deviceId, afterSeq);
    const all = await this.backend.all();
    return all
      .filter((e) => e.deviceId === this.config.deviceId && e.seq > afterSeq)
      .sort((a, b) => a.seq - b.seq);
  }

  async since(cursor: number): Promise<{ events: KiloEvent[]; cursor: number }> {
    if (this.backend.since) return this.backend.since(cursor);
    const all = await this.backend.all();
    return { events: all.slice(cursor), cursor: all.length };
  }

  async byType<T extends KiloEventType>(type: T): Promise<Extract<KiloEvent, { type: T }>[]> {
    if (this.backend.byType) return this.backend.byType(type);
    const all = await this.backend.all();
    return all.filter((e): e is Extract<KiloEvent, { type: T }> => e.type === type);
  }

  loadProjection(): Promise<ProjectionSnapshot | undefined> {
    return this.backend.loadProjection?.() ?? Promise.resolve(undefined);
  }

  async saveProjection(snapshot: ProjectionSnapshot): Promise<void> {
    await this.backend.saveProjection?.(snapshot);
  }

  async getMeta(key: string): Promise<string | undefined> {
    return this.backend.getMeta ? this.backend.getMeta(key) : this.metaFallback.get(key);
  }

  async saveMeta(key: string, value: string): Promise<void> {
    if (this.backend.saveMeta) await this.backend.saveMeta(key, value);
    else this.metaFallback.set(key, value);
  }

  async head(): Promise<StoreHead> {
    const last = await this.backend.lastOf(this.config.deviceId);
    return { seq: last?.seq ?? 0, hash: last?.hash ?? GENESIS_HASH };
  }

  async verify(): Promise<VerifyResult> {
    return verifyEvents(await this.backend.all(), this.config.deviceId);
  }

  importRemote(events: KiloEvent[]): Promise<ImportResult> {
    return this.enqueue(async () => {
      const result: ImportResult = { imported: 0, duplicates: 0, rejected: [] };
      // Indexed lookups (id, device+seq): the cost depends on the batch, not on the log size.
      let all: KiloEvent[] | undefined;
      const fallback = async (): Promise<KiloEvent[]> => (all ??= await this.backend.all());
      const byId = async (id: string): Promise<KiloEvent | undefined> =>
        this.backend.byId ? this.backend.byId(id) : (await fallback()).find((e) => e.id === id);
      const atSeq = async (deviceId: string, seq: number): Promise<KiloEvent | undefined> =>
        this.backend.atSeq
          ? this.backend.atSeq(deviceId, seq)
          : (await fallback()).find((e) => e.deviceId === deviceId && e.seq === seq);
      const reject = (event: unknown, reason: string) => {
        const id = (event as { id?: unknown } | null)?.id;
        result.rejected.push({ id: typeof id === 'string' ? id : '?', reason });
      };
      for (const event of events) {
        const malformed = validateEventShape(event);
        if (malformed) {
          reject(event, `malformed event: ${malformed}`);
          continue;
        }
        if (event.storeId !== this.config.storeId) {
          reject(event, 'foreign store');
          continue;
        }
        let computed: string;
        try {
          computed = await computeEventHash(event);
        } catch {
          reject(event, 'malformed event: payload is not canonical JSON');
          continue;
        }
        if (computed !== event.hash) {
          reject(event, 'hash mismatch');
          continue;
        }
        const sameId = await byId(event.id);
        if (sameId) {
          if (sameId.hash === event.hash) result.duplicates++;
          else reject(event, 'id reused with different content');
          continue;
        }
        if (event.deviceId === this.config.deviceId) {
          reject(event, 'event claims the local device');
          continue;
        }
        if (await atSeq(event.deviceId, event.seq)) {
          reject(event, 'conflicting event at same device and seq');
          continue;
        }
        if (event.seq === 1 && event.prevHash !== GENESIS_HASH) {
          reject(event, 'first event does not link to genesis');
          continue;
        }
        const prev = await atSeq(event.deviceId, event.seq - 1);
        if (prev && prev.hash !== event.prevHash) {
          reject(event, 'prevHash contradicts stored predecessor');
          continue;
        }
        const next = await atSeq(event.deviceId, event.seq + 1);
        if (next && next.prevHash !== event.hash) {
          reject(event, 'hash contradicts stored successor');
          continue;
        }
        all = undefined; // the fallback snapshot is stale once something was added
        const res = await this.backend.add(event); // backends copy on write
        if (res === 'added') {
          result.imported++;
        } else if (res === 'duplicate') result.duplicates++;
        else reject(event, 'conflicting event at same device and seq');
      }
      if (result.imported > 0) this.notify({ kind: 'import', count: result.imported });
      return result;
    });
  }
}

/**
 * Verify every event hash and each device chain independently.
 * Remote chains may have gaps (events still in transit); the local chain may not.
 */
export async function verifyEvents(
  events: KiloEvent[],
  localDeviceId: string,
): Promise<VerifyResult> {
  const byDevice = new Map<string, { index: number; event: KiloEvent }[]>();
  for (let i = 0; i < events.length; i++) {
    const event = events[i]!;
    if ((await computeEventHash(event)) !== event.hash) {
      return { ok: false, brokenAt: i, reason: `hash mismatch on event ${event.id}` };
    }
    const list = byDevice.get(event.deviceId) ?? [];
    list.push({ index: i, event });
    byDevice.set(event.deviceId, list);
  }
  for (const [deviceId, list] of byDevice) {
    const isLocal = deviceId === localDeviceId;
    list.sort((a, b) => a.event.seq - b.event.seq || a.index - b.index);
    let prev: { index: number; event: KiloEvent } | undefined;
    for (const cur of list) {
      const { event, index } = cur;
      if (prev && prev.event.seq === event.seq) {
        return {
          ok: false,
          brokenAt: Math.max(index, prev.index),
          reason: `duplicate seq ${event.seq} on device ${deviceId}`,
        };
      }
      if (!prev) {
        if (event.seq === 1 && event.prevHash !== GENESIS_HASH) {
          return { ok: false, brokenAt: index, reason: 'first event does not link to genesis' };
        }
        if (event.seq !== 1 && isLocal) {
          return { ok: false, brokenAt: index, reason: `local chain starts at seq ${event.seq}` };
        }
      } else if (event.seq === prev.event.seq + 1) {
        if (event.prevHash !== prev.event.hash) {
          return {
            ok: false,
            brokenAt: index,
            reason: `prevHash does not match event seq ${prev.event.seq}`,
          };
        }
      } else if (isLocal) {
        return { ok: false, brokenAt: index, reason: `gap in local chain before seq ${event.seq}` };
      }
      prev = cur;
    }
  }
  return { ok: true };
}
