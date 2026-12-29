import type { KiloEvent } from '@kilo/core';
import type { EventStore } from '../event-store.js';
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
    this.emit({ ...this.status, pending });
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
      });
    } catch (err) {
      this.failures++;
      const conflict = err instanceof TransportError && err.isConflict;
      let pending = this.status.pending;
      try {
        pending = await this.countPending();
      } catch {
        // keep the previous count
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
      });
    }
    return this.status;
  }

  private async readInt(key: string): Promise<number> {
    const raw = await this.opts.store.getMeta(key);
    const n = raw === undefined ? 0 : Number(raw);
    return Number.isSafeInteger(n) && n >= 0 ? n : 0;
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
    let cursor = await this.readInt(PULL_CURSOR_KEY);
    for (;;) {
      const page = await transport.pull(storeId, cursor, 500);
      // Own events come back from the server; they are already in the local log.
      const foreign = page.events.filter((e) => e.deviceId !== deviceId);
      if (foreign.length > 0) {
        const res = await store.importRemote(foreign);
        this.rejected += res.rejected.length;
        const imported = res.imported;
        this.receivedCycle += imported;
        this.receivedTotal += imported;
      }
      if (page.cursor > cursor) {
        cursor = page.cursor;
        await store.saveMeta(PULL_CURSOR_KEY, String(cursor));
      }
      if (!page.more || page.events.length === 0) return;
    }
  }

  private emit(next: SyncStatus): void {
    this.status = next;
    for (const l of [...this.listeners]) l(next);
  }
}
