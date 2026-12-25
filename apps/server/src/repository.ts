import type { DeviceRole, KiloEvent } from '@kilo/core';

export interface StoredEvent {
  /** Global, strictly increasing position, used as the pull cursor. */
  serverSeq: number;
  event: KiloEvent;
}

/**
 * Server-side event persistence. Add-only (invariants 1 and 10): no update, no delete.
 * Implementations: `MemoryServerEventRepository` (tests, dev) and `PostgresRepository`.
 */
export interface PairingCodeRecord {
  /** SHA-256 hex of the normalised code. The code itself is never stored. */
  codeHash: string;
  storeId: string;
  deviceId: string;
  label?: string;
  /** Defaults to `manager` when absent (legacy). */
  role?: DeviceRole;
  /** Epoch milliseconds. */
  expiresAt: number;
}

export interface TokenRecord {
  /** SHA-256 hex of the token. The token itself is never stored. */
  tokenHash: string;
  storeId: string;
  deviceId: string;
  label?: string;
  role?: DeviceRole;
  createdAt: number;
}

/** Device provisioning storage: one-time pairing codes and issued device tokens. */
export interface DeviceRegistry {
  savePairingCode(record: PairingCodeRecord): Promise<void>;
  /** Atomically removes and returns the code if it exists and has not expired at `now`. */
  consumePairingCode(codeHash: string, now: number): Promise<PairingCodeRecord | undefined>;
  saveToken(record: TokenRecord): Promise<void>;
  /** Returns the token unless it has been revoked. */
  findToken(tokenHash: string): Promise<TokenRecord | undefined>;
  /** Revokes every token of the device (in one store when given). Returns how many were revoked. */
  revokeDevice(deviceId: string, now: number, storeId?: string): Promise<number>;
  /** True when the device has at least one non-revoked token of that role in that store. */
  hasActiveDevice(storeId: string, deviceId: string, role: DeviceRole): Promise<boolean>;
}

/** The server signing key pair, as JWK. The private part never leaves the server. */
export interface ServerKeyRecord {
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
  createdAt: number;
}

export interface ArchiveRecord {
  storeId: string;
  /** The register whose month closure this archive covers (one archive per register and month). */
  deviceId: string;
  /** YYYY-MM. */
  month: string;
  eventCount: number;
  /** UTC ISO 8601. */
  createdAt: string;
  manifestSignature: string;
  /** The whole archive text: manifest line, then one event per line. */
  file: string;
}

/** FISCAL: archive and signing-key storage. Insert-only: no update, no delete. */
export interface ArchiveStore {
  /** Returns the stored key pair, or stores `candidate` when none exists (first writer wins). */
  getOrCreateServerKey(candidate: ServerKeyRecord): Promise<ServerKeyRecord>;
  /** Stores the archive unless one exists for (store, device, month). True when stored. */
  saveArchive(record: ArchiveRecord): Promise<boolean>;
  findArchive(storeId: string, month: string, deviceId: string): Promise<ArchiveRecord | undefined>;
  /** Archives of a store, oldest month first then by device, without the file body. */
  listArchives(storeId: string): Promise<Omit<ArchiveRecord, 'file'>[]>;
}

export type ImageContentType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ImageRecord {
  /** UUID, the reference stored in `storefront.*` events as `imageId`. */
  id: string;
  /** SHA-256 hex of the bytes: identical bytes are stored once. */
  sha256: string;
  contentType: ImageContentType;
  bytes: Uint8Array;
  width: number | null;
  height: number | null;
  /** Epoch milliseconds. */
  createdAt: number;
  /** Device that uploaded it first. */
  createdBy: string;
}

/** Storefront images (D6). Insert-only (invariant 10): a replaced image is just unreferenced. */
export interface ImageStore {
  /** Stores the image unless the same bytes exist. Returns the id to use and whether it is new. */
  saveImage(record: ImageRecord): Promise<{ id: string; created: boolean }>;
  findImage(id: string): Promise<ImageRecord | undefined>;
}

/**
 * AI image generation state (K-PLT-140): the sealed provider key (configuration, replaceable) and
 * the generations counted against the daily cap (insert-only). Neither is in the backup.
 */
export interface AiImageStore {
  /** The sealed key of the store, or undefined when none is saved. */
  getAiKey(storeId: string): Promise<string | undefined>;
  /** `null` removes the key. */
  saveAiKey(storeId: string, sealed: string | null, at: number, by: string): Promise<void>;
  /** Atomically counts one generation for that day. False, and nothing counted, when `cap` is reached. */
  reserveAiAttempt(storeId: string, day: string, cap: number, at: number): Promise<boolean>;
  countAiAttempts(storeId: string, day: string): Promise<number>;
}

export interface ServerEventRepository
  extends DeviceRegistry, ArchiveStore, ImageStore, AiImageStore {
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
  /** Ids of the stores that hold at least one event, sorted. */
  storeIds(): Promise<string[]>;
  /**
   * Runs `task` while holding an exclusive lock on the device's chain, so the chain checks of
   * `ingestEvents` and the following `addAll` are atomic across concurrent pushes (and, for
   * PostgreSQL, across server processes).
   */
  withDeviceLock<T>(storeId: string, deviceId: string, task: () => Promise<T>): Promise<T>;
  /** Every event of a store, grouped by device and sorted by seq. */
  byDevice(storeId: string): Promise<Map<string, KiloEvent[]>>;
  /** The events of one device of a store, sorted by seq. */
  deviceEvents(storeId: string, deviceId: string): Promise<KiloEvent[]>;
  /** Every `month.closed` event of the store, in server order. */
  monthClosures(storeId: string): Promise<KiloEvent[]>;
}

/** In-process FIFO lock per key. */
export class KeyedMutex {
  private readonly tails = new Map<string, Promise<unknown>>();

  async run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const run = (this.tails.get(key) ?? Promise.resolve()).then(task, task);
    const tail = run.catch(() => undefined);
    this.tails.set(key, tail);
    try {
      return await run;
    } finally {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }
}

export class MemoryServerEventRepository implements ServerEventRepository {
  private readonly log: { storeId: string; serverSeq: number; event: KiloEvent }[] = [];
  private readonly ids = new Map<string, KiloEvent>();
  private readonly slots = new Map<string, KiloEvent>();
  private readonly codes = new Map<string, PairingCodeRecord>();
  private readonly tokenRecords = new Map<string, TokenRecord>();
  private readonly revoked = new Set<string>();
  private readonly heads = new Map<string, number>();
  private readonly mutex = new KeyedMutex();

  withDeviceLock<T>(storeId: string, deviceId: string, task: () => Promise<T>): Promise<T> {
    return this.mutex.run(`${storeId}#${deviceId}`, task);
  }

  async revokeDevice(deviceId: string, _now: number, storeId?: string): Promise<number> {
    let n = 0;
    for (const rec of this.tokenRecords.values()) {
      if (rec.deviceId !== deviceId || (storeId !== undefined && rec.storeId !== storeId)) continue;
      if (this.revoked.has(rec.tokenHash)) continue;
      this.revoked.add(rec.tokenHash);
      n++;
    }
    return n;
  }

  async hasActiveDevice(storeId: string, deviceId: string, role: DeviceRole): Promise<boolean> {
    for (const rec of this.tokenRecords.values()) {
      if (rec.storeId !== storeId || rec.deviceId !== deviceId) continue;
      if ((rec.role ?? 'manager') !== role || this.revoked.has(rec.tokenHash)) continue;
      return true;
    }
    return false;
  }

  private serverKey: ServerKeyRecord | undefined;
  private readonly archives = new Map<string, ArchiveRecord>();

  async getOrCreateServerKey(candidate: ServerKeyRecord): Promise<ServerKeyRecord> {
    this.serverKey ??= structuredClone(candidate);
    return structuredClone(this.serverKey);
  }

  async saveArchive(record: ArchiveRecord): Promise<boolean> {
    const key = `${record.storeId}#${record.deviceId}#${record.month}`;
    if (this.archives.has(key)) return false;
    this.archives.set(key, { ...record });
    return true;
  }

  async findArchive(
    storeId: string,
    month: string,
    deviceId: string,
  ): Promise<ArchiveRecord | undefined> {
    const r = this.archives.get(`${storeId}#${deviceId}#${month}`);
    return r && { ...r };
  }

  async listArchives(storeId: string): Promise<Omit<ArchiveRecord, 'file'>[]> {
    return [...this.archives.values()]
      .filter((r) => r.storeId === storeId)
      .sort((a, b) => `${a.month}#${a.deviceId}`.localeCompare(`${b.month}#${b.deviceId}`))
      .map((r) => ({
        storeId: r.storeId,
        deviceId: r.deviceId,
        month: r.month,
        eventCount: r.eventCount,
        createdAt: r.createdAt,
        manifestSignature: r.manifestSignature,
      }));
  }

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
    return rec && !this.revoked.has(tokenHash) ? { ...rec } : undefined;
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
    const batchIds = new Set<string>();
    const batchSlots = new Set<string>();
    for (const e of events) {
      const slot = `${storeId}#${e.deviceId}#${e.seq}`;
      if (
        this.ids.has(`${storeId}#${e.id}`) ||
        this.slots.has(slot) ||
        batchIds.has(e.id) ||
        batchSlots.has(slot)
      ) {
        throw new Error(`Refusing to overwrite event ${e.id}`);
      }
      batchIds.add(e.id);
      batchSlots.add(slot);
    }
    return events.map((event) => {
      const stored = structuredClone(event);
      const serverSeq = (this.heads.get(storeId) ?? 0) + 1;
      this.heads.set(storeId, serverSeq);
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
    for (const row of this.log) {
      if (row.storeId !== storeId || row.serverSeq <= after) continue;
      if (items.length >= limit) {
        more = true;
        break;
      }
      items.push({ serverSeq: row.serverSeq, event: structuredClone(row.event) });
    }
    return { items, more };
  }

  async head(storeId: string): Promise<number> {
    return this.heads.get(storeId) ?? 0;
  }

  async storeIds(): Promise<string[]> {
    return [...this.heads.keys()].sort();
  }

  private readonly aiKeys = new Map<string, string>();
  private readonly aiAttempts = new Map<string, number>();

  async getAiKey(storeId: string): Promise<string | undefined> {
    return this.aiKeys.get(storeId);
  }

  async saveAiKey(storeId: string, sealed: string | null): Promise<void> {
    if (sealed === null) this.aiKeys.delete(storeId);
    else this.aiKeys.set(storeId, sealed);
  }

  async reserveAiAttempt(storeId: string, day: string, cap: number): Promise<boolean> {
    // No await between the check and the write: concurrent callers cannot overshoot the cap.
    const used = this.aiAttempts.get(`${storeId}#${day}`) ?? 0;
    if (used >= cap) return false;
    this.aiAttempts.set(`${storeId}#${day}`, used + 1);
    return true;
  }

  async countAiAttempts(storeId: string, day: string): Promise<number> {
    return this.aiAttempts.get(`${storeId}#${day}`) ?? 0;
  }

  private readonly images = new Map<string, ImageRecord>();
  private readonly imageBySha = new Map<string, string>();

  async saveImage(record: ImageRecord): Promise<{ id: string; created: boolean }> {
    const known = this.imageBySha.get(record.sha256);
    if (known) return { id: known, created: false };
    this.images.set(record.id, { ...record, bytes: Uint8Array.from(record.bytes) });
    this.imageBySha.set(record.sha256, record.id);
    return { id: record.id, created: true };
  }

  async findImage(id: string): Promise<ImageRecord | undefined> {
    const r = this.images.get(id);
    return r && { ...r, bytes: Uint8Array.from(r.bytes) };
  }

  async monthClosures(storeId: string): Promise<KiloEvent[]> {
    return this.log
      .filter((r) => r.storeId === storeId && r.event.type === 'month.closed')
      .map((r) => structuredClone(r.event));
  }

  async deviceEvents(storeId: string, deviceId: string): Promise<KiloEvent[]> {
    return this.log
      .filter((r) => r.storeId === storeId && r.event.deviceId === deviceId)
      .map((r) => structuredClone(r.event))
      .sort((a, b) => a.seq - b.seq);
  }

  /** Backup rows in the PostgreSQL column layout (see backup.ts). */
  exportRows(): Record<string, Record<string, unknown>[]> {
    return {
      events: this.log.map((r) => ({
        store_id: r.storeId,
        server_seq: r.serverSeq,
        event_id: r.event.id,
        device_id: r.event.deviceId,
        seq: r.event.seq,
        hash: r.event.hash,
        prev_hash: r.event.prevHash,
        event: structuredClone(r.event),
      })),
      pairing_codes: [...this.codes.values()].map((c) => ({
        code_hash: c.codeHash,
        store_id: c.storeId,
        device_id: c.deviceId,
        label: c.label ?? null,
        role: c.role ?? 'manager',
        expires_at: c.expiresAt,
        consumed_at: null,
      })),
      device_tokens: [...this.tokenRecords.values()].map((t) => ({
        token_hash: t.tokenHash,
        store_id: t.storeId,
        device_id: t.deviceId,
        label: t.label ?? null,
        role: t.role ?? 'manager',
        created_at: t.createdAt,
        revoked_at: this.revoked.has(t.tokenHash) ? t.createdAt : null,
      })),
      server_keys: this.serverKey
        ? [
            {
              slot: 1,
              public_jwk: structuredClone(this.serverKey.publicKeyJwk),
              private_jwk: structuredClone(this.serverKey.privateKeyJwk),
              created_at: this.serverKey.createdAt,
            },
          ]
        : [],
      month_archives: [],
      storefront_images: [...this.images.values()].map((i) => ({
        id: i.id,
        sha256: i.sha256,
        content_type: i.contentType,
        bytes: Buffer.from(i.bytes).toString('base64'),
        width: i.width,
        height: i.height,
        created_at: i.createdAt,
        created_by: i.createdBy,
      })),
      device_month_archives: [...this.archives.values()].map((a) => ({
        store_id: a.storeId,
        device_id: a.deviceId,
        month: a.month,
        event_count: a.eventCount,
        created_at: a.createdAt,
        manifest_signature: a.manifestSignature,
        file: a.file,
      })),
    };
  }

  get isEmpty(): boolean {
    return (
      this.log.length === 0 &&
      this.codes.size === 0 &&
      this.tokenRecords.size === 0 &&
      this.serverKey === undefined &&
      this.archives.size === 0 &&
      this.images.size === 0
    );
  }

  /** Loads backup rows (see `exportRows`) into an empty repository, keeping `serverSeq`. */
  importRows(t: Record<string, Record<string, unknown>[]>): void {
    if (!this.isEmpty) throw new Error('Refusing to restore into a non-empty repository');
    for (const r of t.events ?? []) {
      const storeId = r.store_id as string;
      const event = structuredClone(r.event) as KiloEvent;
      const serverSeq = r.server_seq as number;
      this.log.push({ storeId, serverSeq, event });
      this.ids.set(`${storeId}#${event.id}`, event);
      this.slots.set(`${storeId}#${event.deviceId}#${event.seq}`, event);
      this.heads.set(storeId, Math.max(this.heads.get(storeId) ?? 0, serverSeq));
    }
    this.log.sort((a, b) => a.serverSeq - b.serverSeq);
    for (const r of t.pairing_codes ?? []) {
      if (r.consumed_at !== null) continue;
      this.codes.set(r.code_hash as string, {
        codeHash: r.code_hash as string,
        storeId: r.store_id as string,
        deviceId: r.device_id as string,
        ...(r.label === null ? {} : { label: r.label as string }),
        role: (r.role ?? 'manager') as DeviceRole,
        expiresAt: r.expires_at as number,
      });
    }
    for (const r of t.device_tokens ?? []) {
      const hash = r.token_hash as string;
      this.tokenRecords.set(hash, {
        tokenHash: hash,
        storeId: r.store_id as string,
        deviceId: r.device_id as string,
        ...(r.label === null ? {} : { label: r.label as string }),
        role: (r.role ?? 'manager') as DeviceRole,
        createdAt: r.created_at as number,
      });
      if (r.revoked_at !== null) this.revoked.add(hash);
    }
    const k = t.server_keys?.[0];
    if (k) {
      this.serverKey = {
        publicKeyJwk: structuredClone(k.public_jwk) as JsonWebKey,
        privateKeyJwk: structuredClone(k.private_jwk) as JsonWebKey,
        createdAt: k.created_at as number,
      };
    }
    for (const r of t.storefront_images ?? []) {
      const rec: ImageRecord = {
        id: r.id as string,
        sha256: r.sha256 as string,
        contentType: r.content_type as ImageContentType,
        bytes: Uint8Array.from(Buffer.from(r.bytes as string, 'base64')),
        width: r.width as number | null,
        height: r.height as number | null,
        createdAt: r.created_at as number,
        createdBy: r.created_by as string,
      };
      this.images.set(rec.id, rec);
      this.imageBySha.set(rec.sha256, rec.id);
    }
    for (const r of t.device_month_archives ?? []) {
      const rec: ArchiveRecord = {
        storeId: r.store_id as string,
        deviceId: r.device_id as string,
        month: r.month as string,
        eventCount: r.event_count as number,
        createdAt: r.created_at as string,
        manifestSignature: r.manifest_signature as string,
        file: r.file as string,
      };
      this.archives.set(`${rec.storeId}#${rec.deviceId}#${rec.month}`, rec);
    }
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
