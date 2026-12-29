import type { KiloEvent } from '@kilo/core';
import type { EventStore } from '../event-store.js';
import { needsNewerVersion, syncSchema } from './schema.js';
import { TransportError, type SyncTransport } from './transport.js';

export interface SyncStatus {
  state: 'synced' | 'syncing' | 'offline';
  /** Local events not yet acknowledged by the server. */
  pending: number;
  lastSyncAt?: string;
  /** Last failure message while offline. */
  error?: string;
  /** True after a chain conflict, which needs a human, not a retry. */
  conflict?: boolean;
  /**
   * The server holds events this build cannot read: « mise à jour nécessaire ». They are fetched
   * again after the update. Persisted, so it is also set offline. Selling is never blocked.
   */
  needsUpdate?: boolean;
  /** Remote events the local store refused on import (cumulative this session). */
  rejected?: number;
  /** Remote events imported in the last cycle. */
  received?: number;
  /** Remote events imported since the engine started. */
  receivedTotal?: number;
}

export interface SyncEngineOptions {
  store: EventStore;
  transport: SyncTransport;
  storeId: string;
  deviceId: string;
  /** Delay between successful cycles. */
  intervalMs: number;
  maxBackoffMs?: number;
  batchSize?: number;
  /**
   * JSON bytes per push, so that large events (imported sales days) stay under the server's body
   * limit. A single larger event is still sent alone. Default 2 MiB.
   */
  maxBatchBytes?: number;
  now?: () => string;
  /** In [0, 1). Injectable for tests. */
  random?: () => number;
}

export const PUSHED_SEQ_KEY = 'sync.pushedSeq';
export const PULL_CURSOR_KEY = 'sync.pullCursor';
/** `syncSchema()` of the last build that pulled up to the end. */
export const KNOWN_SCHEMA_KEY = 'sync.knownSchema';
/** `syncSchema()` of a pull restarted from zero, which may not have reached the end yet. */
export const CATCH_UP_KEY = 'sync.catchUp';
/** Cursor before the first page holding an event this build cannot read; '' when there is none. */
export const NEEDS_UPDATE_KEY = 'sync.needsUpdate';

export type StatusListener = (status: SyncStatus) => void;

/**
 * Pushes the device's own events and pulls everyone else's. It only reads the store and
 * imports remote events, so local writes are never blocked by the network (invariant 2).
 */
export class SyncEngine {
  private status: SyncStatus = { state: 'synced', pending: 0 };
  private readonly listeners = new Set<StatusListener>();
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  private inFlight: Promise<SyncStatus> | undefined;
  private rejected = 0;
  private receivedTotal = 0;
  private receivedCycle = 0;
  /** The pull position was checked against the stored fingerprint and refusals. */
  private prepared = false;
  /** This engine met an event its build cannot read. */
  private unreadable = false;
  private readonly batchSize: number;
  private readonly maxBackoffMs: number;
  private readonly now: () => string;
  private readonly random: () => number;

  /** Observable-like: subscribe emits the current status, then every change. */
  readonly status$ = {
    subscribe: (listener: StatusListener): (() => void) => {
      this.listeners.add(listener);
      listener(this.status);
      return () => {
        this.listeners.delete(listener);
      };
    },
  };

  constructor(private readonly opts: SyncEngineOptions) {
    this.batchSize = opts.batchSize ?? 200;
    this.maxBackoffMs = opts.maxBackoffMs ?? 5 * 60_000;
    this.now = opts.now ?? (() => new Date().toISOString());
    this.random = opts.random ?? Math.random;
  }

  getStatus(): SyncStatus {
    return this.status;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    void this.cycle();
  }

  stop(): void {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** Delay before the next attempt after `failures` consecutive failures (0 = success). */
  nextDelayMs(failures: number = this.failures): number {
    if (failures <= 0) return this.opts.intervalMs;
    const exp = Math.min(this.maxBackoffMs, this.opts.intervalMs * 2 ** Math.min(failures, 30));
    return Math.round(exp / 2 + (this.random() * exp) / 2);
  }

  /** Recompute `pending` after a local write, without touching the network. */
  async refreshPending(): Promise<void> {
    const pending = await this.countPending();
    const needsUpdate = await this.needsUpdate();
    const rest = { ...this.status };
    delete rest.needsUpdate;
    this.emit({ ...rest, pending, ...needsUpdate });
  }

  /** Run one push+pull cycle now. Concurrent calls share the same run. Never throws. */
  syncNow(): Promise<SyncStatus> {
    this.inFlight ??= this.runOnce().finally(() => {
      this.inFlight = undefined;
    });
    return this.inFlight;
  }

  private async cycle(): Promise<void> {
    if (!this.running) return;
    await this.syncNow();
    if (!this.running) return;
    this.timer = setTimeout(() => void this.cycle(), this.nextDelayMs());
    (this.timer as { unref?: () => void }).unref?.();
  }

  private async runOnce(): Promise<SyncStatus> {
    this.emit({ ...this.status, state: 'syncing' });
    this.receivedCycle = 0;
    try {
      await this.push();
      await this.pull();
      this.failures = 0;
      this.emit({
        state: 'synced',
        pending: await this.countPending(),
        lastSyncAt: this.now(),
        rejected: this.rejected,
        received: this.receivedCycle,
        receivedTotal: this.receivedTotal,
        ...(await this.needsUpdate()),
      });
    } catch (err) {
      this.failures++;
      const conflict = err instanceof TransportError && err.isConflict;
      let pending = this.status.pending;
      let needsUpdate: Pick<SyncStatus, 'needsUpdate'> = this.status.needsUpdate
        ? { needsUpdate: true }
        : {};
      try {
        pending = await this.countPending();
        needsUpdate = await this.needsUpdate();
      } catch {
        // keep the previous values
      }
      this.emit({
        state: 'offline',
        pending,
        ...(this.status.lastSyncAt ? { lastSyncAt: this.status.lastSyncAt } : {}),
        error: err instanceof Error ? err.message : String(err),
        ...(conflict ? { conflict: true } : {}),
        rejected: this.rejected,
        received: this.receivedCycle,
        receivedTotal: this.receivedTotal,
        ...needsUpdate,
      });
    }
    return this.status;
  }

  private async readInt(key: string): Promise<number> {
    const raw = await this.opts.store.getMeta(key);
    const n = raw === undefined ? 0 : Number(raw);
    return Number.isSafeInteger(n) && n >= 0 ? n : 0;
  }

  /** `NEEDS_UPDATE_KEY` as a cursor, undefined when nothing is waiting for an update. */
  private async unreadableFrom(): Promise<number | undefined> {
    const raw = await this.opts.store.getMeta(NEEDS_UPDATE_KEY);
    return raw ? this.readInt(NEEDS_UPDATE_KEY) : undefined;
  }

  private async needsUpdate(): Promise<Pick<SyncStatus, 'needsUpdate'>> {
    return (await this.unreadableFrom()) === undefined ? {} : { needsUpdate: true };
  }

  /**
   * Once per engine, before the first pull. A build that knows other types than the last complete
   * pull restarts from zero (the import is idempotent; a restart already under way resumes).
   * Events refused earlier are asked again, since this build may be newer.
   */
  private async preparePull(schema: string): Promise<void> {
    if (this.prepared) return;
    const { store } = this.opts;
    const known = await store.getMeta(KNOWN_SCHEMA_KEY);
    if (known !== schema && (await store.getMeta(CATCH_UP_KEY)) !== schema) {
      // Cursor first: an interruption between the two writes restarts again.
      await store.saveMeta(PULL_CURSOR_KEY, '0');
      await store.saveMeta(CATCH_UP_KEY, schema);
    }
    const from = await this.unreadableFrom();
    if (from !== undefined && from < (await this.readInt(PULL_CURSOR_KEY))) {
      await store.saveMeta(PULL_CURSOR_KEY, String(from));
    }
    this.prepared = true;
  }

  /** The pull reached the end of the server's log. */
  private async completePull(schema: string): Promise<void> {
    const { store } = this.opts;
    if ((await store.getMeta(KNOWN_SCHEMA_KEY)) !== schema) {
      await store.saveMeta(KNOWN_SCHEMA_KEY, schema);
    }
    // Everything since the recorded position was read by this build: nothing is missing any more.
    if (!this.unreadable && (await this.unreadableFrom()) !== undefined) {
      await store.saveMeta(NEEDS_UPDATE_KEY, '');
    }
  }

  private async unpushed(): Promise<KiloEvent[]> {
    const pushed = await this.readInt(PUSHED_SEQ_KEY);
    return this.opts.store.ownAfter(pushed);
  }

  private async countPending(): Promise<number> {
    return (await this.unpushed()).length;
  }

  private async push(): Promise<void> {
    const { storeId, deviceId, transport, store } = this.opts;
    const todo = await this.unpushed();
    const maxBytes = this.opts.maxBatchBytes ?? 2 * 1024 * 1024;
    const encoder = new TextEncoder();
    for (let i = 0; i < todo.length;) {
      let end = i;
      let bytes = 0;
      while (end < todo.length && end - i < this.batchSize) {
        bytes += encoder.encode(JSON.stringify(todo[end])).length + 1;
        if (bytes > maxBytes && end > i) break;
        end++;
      }
      const batch = todo.slice(i, end);
      await transport.push(storeId, deviceId, batch);
      await store.saveMeta(PUSHED_SEQ_KEY, String(batch[batch.length - 1]!.seq));
      this.emit({ ...this.status, pending: todo.length - end });
      i = end;
    }
  }

  private async pull(): Promise<void> {
    const { storeId, deviceId, transport, store } = this.opts;
    const schema = syncSchema();
    await this.preparePull(schema);
    let cursor = await this.readInt(PULL_CURSOR_KEY);
    for (;;) {
      const page = await transport.pull(storeId, cursor, 500);
      // Own events come back from the server; they are already in the local log.
      const foreign = page.events.filter((e) => e.deviceId !== deviceId);
      if (foreign.length > 0) {
        const res = await store.importRemote(foreign);
        this.rejected += res.rejected.length;
        if (res.rejected.some((r) => needsNewerVersion(r.reason))) {
          this.unreadable = true;
          // Recorded before the cursor moves past the page.
          const from = await this.unreadableFrom();
          if (from === undefined || cursor < from) {
            await store.saveMeta(NEEDS_UPDATE_KEY, String(cursor));
          }
        }
        const imported = res.imported;
        this.receivedCycle += imported;
        this.receivedTotal += imported;
      }
      if (page.cursor > cursor) {
        cursor = page.cursor;
        await store.saveMeta(PULL_CURSOR_KEY, String(cursor));
      }
      if (!page.more || page.events.length === 0) break;
    }
    await this.completePull(schema);
  }

  private emit(next: SyncStatus): void {
    this.status = next;
    for (const l of [...this.listeners]) l(next);
  }
}
