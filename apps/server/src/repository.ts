import type { KiloEvent } from '@kilo/core';

export interface StoredEvent {
  /** Global, strictly increasing position, used as the pull cursor. */
  serverSeq: number;
  event: KiloEvent;
}

/**
 * Server-side event persistence. Add-only (invariants 1 and 10): no update, no delete.
 * The PostgreSQL adapter arrives in M5; this interface is its contract.
 */
export interface PairingCodeRecord {
  /** SHA-256 hex of the normalised code. The code itself is never stored. */
  codeHash: string;
  storeId: string;
  deviceId: string;
  label?: string;
  /** Epoch milliseconds. */
  expiresAt: number;
}

export interface TokenRecord {
  /** SHA-256 hex of the token. The token itself is never stored. */
  tokenHash: string;
  storeId: string;
  deviceId: string;
  label?: string;
  createdAt: number;
}

/** Device provisioning storage: one-time pairing codes and issued device tokens. */
export interface DeviceRegistry {
  savePairingCode(record: PairingCodeRecord): Promise<void>;
  /** Atomically removes and returns the code if it exists and has not expired at `now`. */
  consumePairingCode(codeHash: string, now: number): Promise<PairingCodeRecord | undefined>;
  saveToken(record: TokenRecord): Promise<void>;
  findToken(tokenHash: string): Promise<TokenRecord | undefined>;
}

export interface ServerEventRepository extends DeviceRegistry {
  byId(storeId: string, id: string): Promise<KiloEvent | undefined>;
  bySlot(storeId: string, deviceId: string, seq: number): Promise<KiloEvent | undefined>;
  /** Atomically append a validated batch. Returns the serverSeq assigned to each, in order. */
  addAll(storeId: string, events: KiloEvent[]): Promise<number[]>;
  /** Events with serverSeq > after, ascending, at most `limit`, plus whether more remain. */
  page(
    storeId: string,
    after: number,
    limit: number,
  ): Promise<{ items: StoredEvent[]; more: boolean }>;
  /** Highest serverSeq of the store (0 when empty). */
  head(storeId: string): Promise<number>;
  /** Every event of a store, grouped by device and sorted by seq. */
  byDevice(storeId: string): Promise<Map<string, KiloEvent[]>>;
}

export class MemoryServerEventRepository implements ServerEventRepository {
  private readonly log: { storeId: string; serverSeq: number; event: KiloEvent }[] = [];
  private readonly ids = new Map<string, KiloEvent>();
  private readonly slots = new Map<string, KiloEvent>();
  private readonly codes = new Map<string, PairingCodeRecord>();
  private readonly tokenRecords = new Map<string, TokenRecord>();

  async savePairingCode(record: PairingCodeRecord): Promise<void> {
    this.codes.set(record.codeHash, { ...record });
  }

  async consumePairingCode(codeHash: string, now: number): Promise<PairingCodeRecord | undefined> {
    const rec = this.codes.get(codeHash);
    if (!rec) return undefined;
    // Single use: burned even when expired.
    this.codes.delete(codeHash);
    return rec.expiresAt > now ? rec : undefined;
  }

  async saveToken(record: TokenRecord): Promise<void> {
    this.tokenRecords.set(record.tokenHash, { ...record });
  }

  async findToken(tokenHash: string): Promise<TokenRecord | undefined> {
    const rec = this.tokenRecords.get(tokenHash);
    return rec && { ...rec };
  }

  async byId(storeId: string, id: string): Promise<KiloEvent | undefined> {
    const e = this.ids.get(`${storeId}#${id}`);
    return e && structuredClone(e);
  }

  async bySlot(storeId: string, deviceId: string, seq: number): Promise<KiloEvent | undefined> {
    const e = this.slots.get(`${storeId}#${deviceId}#${seq}`);
    return e && structuredClone(e);
  }

  async addAll(storeId: string, events: KiloEvent[]): Promise<number[]> {
    for (const e of events) {
      if (
        this.ids.has(`${storeId}#${e.id}`) ||
        this.slots.has(`${storeId}#${e.deviceId}#${e.seq}`)
      ) {
        throw new Error(`Refusing to overwrite event ${e.id}`);
      }
    }
    return events.map((event) => {
      const stored = structuredClone(event);
      const serverSeq = this.log.length + 1;
      this.log.push({ storeId, serverSeq, event: stored });
      this.ids.set(`${storeId}#${stored.id}`, stored);
      this.slots.set(`${storeId}#${stored.deviceId}#${stored.seq}`, stored);
      return serverSeq;
    });
  }

  async page(
    storeId: string,
    after: number,
    limit: number,
  ): Promise<{ items: StoredEvent[]; more: boolean }> {
    const items: StoredEvent[] = [];
    let more = false;
    for (let i = Math.max(0, after); i < this.log.length; i++) {
      const row = this.log[i]!;
      if (row.storeId !== storeId) continue;
      if (items.length >= limit) {
        more = true;
        break;
      }
      items.push({ serverSeq: row.serverSeq, event: structuredClone(row.event) });
    }
    return { items, more };
  }

  async head(storeId: string): Promise<number> {
    for (let i = this.log.length - 1; i >= 0; i--) {
      if (this.log[i]!.storeId === storeId) return this.log[i]!.serverSeq;
    }
    return 0;
  }

  async byDevice(storeId: string): Promise<Map<string, KiloEvent[]>> {
    const out = new Map<string, KiloEvent[]>();
    for (const row of this.log) {
      if (row.storeId !== storeId) continue;
      const list = out.get(row.event.deviceId) ?? [];
      list.push(structuredClone(row.event));
      out.set(row.event.deviceId, list);
    }
    for (const list of out.values()) list.sort((a, b) => a.seq - b.seq);
    return out;
  }
}
