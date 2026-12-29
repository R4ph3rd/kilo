import pg from 'pg';
import type { DeviceRole, KiloEvent } from '@kilo/core';
import {
  KeyedMutex,
  type ArchiveRecord,
  type ImageContentType,
  type ImageRecord,
  type ServerKeyRecord,
  type PairingCodeRecord,
  type ServerEventRepository,
  type StoredEvent,
  type TokenRecord,
} from './repository.js';
import {
  contactFromRow,
  contactRow,
  customerFromRow,
  customerRow,
  type CustomerRecord,
  type OrderContactRecord,
  type SessionRecord,
} from './customer-store.js';

// pg returns bigint as string; our values stay far below 2^53.
pg.types.setTypeParser(20, (v) => Number(v));

const lockKey = (kind: string, ...parts: string[]) => `${kind}:${parts.join('\u001f')}`;

/**
 * PostgreSQL implementation. The `events` table is append-only (trigger plus INSERT/SELECT
 * grants, see migrations/0001_events.sql); this class only ever issues INSERT and SELECT on it.
 * Run `runMigrations` first.
 */
export class PostgresRepository implements ServerEventRepository {
  private readonly pool: pg.Pool;
  /** Holds the clients that carry advisory locks, so lock waiters can never starve `pool`. */
  private readonly lockPool: pg.Pool;

  constructor(config: pg.PoolConfig) {
    this.pool = new pg.Pool(config);
    this.lockPool = new pg.Pool({ ...config, max: 50 });
    // An idle client dropping must not crash the process.
    this.pool.on('error', () => undefined);
    this.lockPool.on('error', () => undefined);
  }

  /** The pool, for migrations and tests. */
  get rawPool(): pg.Pool {
    return this.pool;
  }

  async close(): Promise<void> {
    await Promise.all([this.pool.end(), this.lockPool.end()]);
  }

  async getOrCreateServerKey(candidate: ServerKeyRecord): Promise<ServerKeyRecord> {
    await this.pool.query(
      `INSERT INTO server_keys (slot, public_jwk, private_jwk, created_at)
       VALUES (1, $1::jsonb, $2::jsonb, $3) ON CONFLICT (slot) DO NOTHING`,
      [
        JSON.stringify(candidate.publicKeyJwk),
        JSON.stringify(candidate.privateKeyJwk),
        candidate.createdAt,
      ],
    );
    const { rows } = await this.pool.query<{
      public_jwk: JsonWebKey;
      private_jwk: JsonWebKey;
      created_at: number;
    }>('SELECT public_jwk, private_jwk, created_at FROM server_keys WHERE slot = 1');
    const row = rows[0]!;
    return {
      publicKeyJwk: row.public_jwk,
      privateKeyJwk: row.private_jwk,
      createdAt: row.created_at,
    };
  }

  async saveArchive(r: ArchiveRecord): Promise<boolean> {
    const res = await this.pool.query(
      `INSERT INTO device_month_archives
         (store_id, device_id, month, event_count, created_at, manifest_signature, file)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (store_id, device_id, month) DO NOTHING`,
      [r.storeId, r.deviceId, r.month, r.eventCount, r.createdAt, r.manifestSignature, r.file],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async findArchive(
    storeId: string,
    month: string,
    deviceId: string,
  ): Promise<ArchiveRecord | undefined> {
    const { rows } = await this.pool.query<{
      event_count: number;
      created_at: string;
      manifest_signature: string;
      file: string;
    }>(
      `SELECT event_count, created_at, manifest_signature, file FROM device_month_archives
       WHERE store_id = $1 AND month = $2 AND device_id = $3`,
      [storeId, month, deviceId],
    );
    const row = rows[0];
    if (!row) return undefined;
    return {
      storeId,
      deviceId,
      month,
      eventCount: Number(row.event_count),
      createdAt: row.created_at,
      manifestSignature: row.manifest_signature,
      file: row.file,
    };
  }

  async listArchives(storeId: string): Promise<Omit<ArchiveRecord, 'file'>[]> {
    const { rows } = await this.pool.query<{
      device_id: string;
      month: string;
      event_count: number;
      created_at: string;
      manifest_signature: string;
    }>(
      `SELECT device_id, month, event_count, created_at, manifest_signature
       FROM device_month_archives WHERE store_id = $1 ORDER BY month, device_id`,
      [storeId],
    );
    return rows.map((r) => ({
      storeId,
      deviceId: r.device_id,
      month: r.month,
      eventCount: Number(r.event_count),
      createdAt: r.created_at,
      manifestSignature: r.manifest_signature,
    }));
  }

  async savePairingCode(r: PairingCodeRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO pairing_codes (code_hash, store_id, device_id, label, expires_at, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (code_hash) DO UPDATE
         SET store_id = EXCLUDED.store_id, device_id = EXCLUDED.device_id,
             label = EXCLUDED.label, expires_at = EXCLUDED.expires_at, role = EXCLUDED.role,
             consumed_at = NULL`,
      [r.codeHash, r.storeId, r.deviceId, r.label ?? null, r.expiresAt, r.role ?? 'manager'],
    );
  }

  async consumePairingCode(codeHash: string, now: number): Promise<PairingCodeRecord | undefined> {
    // One atomic statement: of two concurrent callers only one gets the row.
    // Single use: burned even when expired.
    const { rows } = await this.pool.query<{
      store_id: string;
      device_id: string;
      label: string | null;
      role: DeviceRole;
      expires_at: number;
    }>(
      `UPDATE pairing_codes SET consumed_at = $2
       WHERE code_hash = $1 AND consumed_at IS NULL
       RETURNING store_id, device_id, label, role, expires_at`,
      [codeHash, now],
    );
    const row = rows[0];
    if (!row || row.expires_at <= now) return undefined;
    return {
      codeHash,
      storeId: row.store_id,
      deviceId: row.device_id,
      ...(row.label === null ? {} : { label: row.label }),
      role: row.role,
      expiresAt: row.expires_at,
    };
  }

  async saveToken(r: TokenRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO device_tokens (token_hash, store_id, device_id, label, created_at, role)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [r.tokenHash, r.storeId, r.deviceId, r.label ?? null, r.createdAt, r.role ?? 'manager'],
    );
  }

  async findToken(tokenHash: string): Promise<TokenRecord | undefined> {
    const { rows } = await this.pool.query<{
      store_id: string;
      device_id: string;
      label: string | null;
      role: DeviceRole;
      created_at: number;
    }>(
      `SELECT store_id, device_id, label, role, created_at FROM device_tokens
       WHERE token_hash = $1 AND revoked_at IS NULL`,
      [tokenHash],
    );
    const row = rows[0];
    if (!row) return undefined;
    return {
      tokenHash,
      storeId: row.store_id,
      deviceId: row.device_id,
      ...(row.label === null ? {} : { label: row.label }),
      role: row.role,
      createdAt: row.created_at,
    };
  }

  async revokeDevice(deviceId: string, now: number, storeId?: string): Promise<number> {
    const res = await this.pool.query(
      `UPDATE device_tokens SET revoked_at = $2
       WHERE device_id = $1 AND revoked_at IS NULL AND ($3::text IS NULL OR store_id = $3)`,
      [deviceId, now, storeId ?? null],
    );
    return res.rowCount ?? 0;
  }

  async hasActiveDevice(storeId: string, deviceId: string, role: DeviceRole): Promise<boolean> {
    const { rows } = await this.pool.query(
      `SELECT 1 FROM device_tokens
       WHERE store_id = $1 AND device_id = $2 AND role = $3 AND revoked_at IS NULL LIMIT 1`,
      [storeId, deviceId, role],
    );
    return rows.length > 0;
  }

  async byId(storeId: string, id: string): Promise<KiloEvent | undefined> {
    const { rows } = await this.pool.query<{ event: KiloEvent }>(
      'SELECT event FROM events WHERE store_id = $1 AND event_id = $2',
      [storeId, id],
    );
    return rows[0]?.event;
  }

  async bySlot(storeId: string, deviceId: string, seq: number): Promise<KiloEvent | undefined> {
    const { rows } = await this.pool.query<{ event: KiloEvent }>(
      'SELECT event FROM events WHERE store_id = $1 AND device_id = $2 AND seq = $3',
      [storeId, deviceId, seq],
    );
    return rows[0]?.event;
  }

  private readonly mutex = new KeyedMutex();

  /**
   * FIFO in process, then a transaction-scoped advisory lock so other server processes are
   * excluded too. Lock holders use `lockPool`, so waiting for a lock never starves `pool`.
   */
  withDeviceLock<T>(storeId: string, deviceId: string, task: () => Promise<T>): Promise<T> {
    return this.mutex.run(`${storeId}#${deviceId}`, () => this.lockedRun(storeId, deviceId, task));
  }

  private async lockedRun<T>(
    storeId: string,
    deviceId: string,
    task: () => Promise<T>,
  ): Promise<T> {
    const client = await this.lockPool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
        lockKey('device', storeId, deviceId),
      ]);
      const out = await task();
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async addAll(storeId: string, events: KiloEvent[]): Promise<number[]> {
    if (events.length === 0) return [];
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Serialise appends per store so serverSeq is gapless and commits in order:
      // a puller can never read past a seq that is still uncommitted.
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
        lockKey('store', storeId),
      ]);
      const { rows } = await client.query<{ server_seq: number }>(
        `INSERT INTO events (store_id, server_seq, event_id, device_id, seq, hash, prev_hash, event)
         SELECT $1,
                (SELECT COALESCE(MAX(server_seq), 0) FROM events WHERE store_id = $1) + t.n,
                t.id, t.device_id, t.seq, t.hash, t.prev_hash, t.event::jsonb
         FROM unnest($2::text[], $3::text[], $4::bigint[], $5::text[], $6::text[], $7::text[])
              WITH ORDINALITY AS t(id, device_id, seq, hash, prev_hash, event, n)
         ORDER BY t.n
         RETURNING server_seq`,
        [
          storeId,
          events.map((e) => e.id),
          events.map((e) => e.deviceId),
          events.map((e) => e.seq),
          events.map((e) => e.hash),
          events.map((e) => e.prevHash),
          events.map((e) => JSON.stringify(e)),
        ],
      );
      await client.query('COMMIT');
      return rows.map((r) => r.server_seq).sort((a, b) => a - b);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async page(
    storeId: string,
    after: number,
    limit: number,
    maxBytes?: number,
  ): Promise<{ items: StoredEvent[]; more: boolean }> {
    if (maxBytes === undefined) {
      const { rows } = await this.pool.query<{ server_seq: number; event: KiloEvent }>(
        `SELECT server_seq, event FROM events
         WHERE store_id = $1 AND server_seq > $2
         ORDER BY server_seq LIMIT $3`,
        [storeId, after, limit + 1],
      );
      return {
        items: rows.slice(0, limit).map((r) => ({ serverSeq: r.server_seq, event: r.event })),
        more: rows.length > limit,
      };
    }
    // The cut is made in the database: events left out of the page are never transferred.
    // `event::text` is a little longer than the compact JSON sent, so the cap errs low.
    const { rows } = await this.pool.query<{ server_seq: number; event: KiloEvent | null }>(
      `SELECT server_seq,
              CASE WHEN n <= $4 AND (n = 1 OR bytes <= $5) THEN event END AS event
       FROM (
         SELECT server_seq, event,
                row_number() OVER w AS n,
                sum(octet_length(event::text) + 1) OVER w AS bytes
         FROM (SELECT server_seq, event FROM events
               WHERE store_id = $1 AND server_seq > $2
               ORDER BY server_seq LIMIT $3) candidates
         WINDOW w AS (ORDER BY server_seq ROWS UNBOUNDED PRECEDING)
       ) sized
       ORDER BY server_seq`,
      [storeId, after, limit + 1, limit, maxBytes],
    );
    const items: StoredEvent[] = [];
    for (const r of rows) {
      if (r.event === null) break;
      items.push({ serverSeq: r.server_seq, event: r.event });
    }
    return { items, more: rows.length > items.length };
  }

  async head(storeId: string): Promise<number> {
    const { rows } = await this.pool.query<{ head: number }>(
      'SELECT COALESCE(MAX(server_seq), 0) AS head FROM events WHERE store_id = $1',
      [storeId],
    );
    return rows[0]?.head ?? 0;
  }

  async storeIds(): Promise<string[]> {
    const { rows } = await this.pool.query<{ store_id: string }>(
      'SELECT DISTINCT store_id FROM events ORDER BY store_id',
    );
    return rows.map((r) => r.store_id);
  }

  async saveImage(r: ImageRecord): Promise<{ id: string; created: boolean }> {
    const res = await this.pool.query<{ id: string }>(
      `INSERT INTO storefront_images
         (id, sha256, content_type, bytes, width, height, created_at, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (sha256) DO NOTHING RETURNING id`,
      [
        r.id,
        r.sha256,
        r.contentType,
        Buffer.from(r.bytes),
        r.width,
        r.height,
        r.createdAt,
        r.createdBy,
      ],
    );
    if (res.rows[0]) return { id: res.rows[0].id, created: true };
    const { rows } = await this.pool.query<{ id: string }>(
      'SELECT id FROM storefront_images WHERE sha256 = $1',
      [r.sha256],
    );
    return { id: rows[0]!.id, created: false };
  }

  async findImage(id: string): Promise<ImageRecord | undefined> {
    const { rows } = await this.pool.query<{
      id: string;
      sha256: string;
      content_type: ImageContentType;
      bytes: Buffer;
      width: number | null;
      height: number | null;
      created_at: number;
      created_by: string;
    }>(
      `SELECT id, sha256, content_type, bytes, width, height, created_at, created_by
       FROM storefront_images WHERE id = $1`,
      [id],
    );
    const row = rows[0];
    if (!row) return undefined;
    return {
      id: row.id,
      sha256: row.sha256,
      contentType: row.content_type,
      bytes: new Uint8Array(row.bytes),
      width: row.width,
      height: row.height,
      createdAt: row.created_at,
      createdBy: row.created_by,
    };
  }

  /* ---- personal data (M9, D1): the only tables with UPDATE besides device provisioning ---- */

  private async insertIgnore(table: string, row: Record<string, unknown>): Promise<boolean> {
    const cols = Object.keys(row);
    const res = await this.pool.query(
      `INSERT INTO ${table} (${cols.join(', ')})
       VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) ON CONFLICT DO NOTHING`,
      cols.map((c) => row[c]),
    );
    return (res.rowCount ?? 0) > 0;
  }

  createCustomer(record: CustomerRecord): Promise<boolean> {
    return this.insertIgnore('customer_pii', customerRow(record));
  }

  async findCustomer(storeId: string, customerId: string): Promise<CustomerRecord | undefined> {
    const { rows } = await this.pool.query(
      'SELECT * FROM customer_pii WHERE store_id = $1 AND customer_id = $2',
      [storeId, customerId],
    );
    return rows[0] ? customerFromRow(rows[0]) : undefined;
  }

  async findCustomerByEmail(storeId: string, email: string): Promise<CustomerRecord | undefined> {
    const { rows } = await this.pool.query(
      'SELECT * FROM customer_pii WHERE store_id = $1 AND email = $2',
      [storeId, email],
    );
    return rows[0] ? customerFromRow(rows[0]) : undefined;
  }

  async setPasswordHash(storeId: string, customerId: string, passwordHash: string): Promise<void> {
    await this.pool.query(
      `UPDATE customer_pii SET password_hash = $3
       WHERE store_id = $1 AND customer_id = $2 AND erased_at IS NULL`,
      [storeId, customerId, passwordHash],
    );
  }

  async eraseCustomer(storeId: string, customerId: string, now: number): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE customer_pii
         SET display_name = NULL, phone = NULL, email = NULL, password_hash = NULL,
             erased_at = COALESCE(erased_at, $3)
         WHERE store_id = $1 AND customer_id = $2`,
        [storeId, customerId, now],
      );
      await client.query(
        `UPDATE order_contacts
         SET guest_name = NULL, guest_phone = NULL, erased_at = COALESCE(erased_at, $3)
         WHERE store_id = $1 AND customer_id = $2`,
        [storeId, customerId, now],
      );
      await client.query(
        `UPDATE customer_sessions SET revoked_at = COALESCE(revoked_at, $3)
         WHERE store_id = $1 AND customer_id = $2`,
        [storeId, customerId, now],
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async saveSession(r: SessionRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO customer_sessions (token_hash, store_id, customer_id, created_at, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [r.tokenHash, r.storeId, r.customerId, r.createdAt, r.expiresAt],
    );
  }

  async findSession(tokenHash: string, now: number): Promise<SessionRecord | undefined> {
    const { rows } = await this.pool.query<{
      store_id: string;
      customer_id: string;
      created_at: number;
      expires_at: number;
    }>(
      `SELECT store_id, customer_id, created_at, expires_at FROM customer_sessions
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > $2`,
      [tokenHash, now],
    );
    const row = rows[0];
    if (!row) return undefined;
    return {
      tokenHash,
      storeId: row.store_id,
      customerId: row.customer_id,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    };
  }

  async revokeSession(tokenHash: string, now: number): Promise<void> {
    await this.pool.query(
      'UPDATE customer_sessions SET revoked_at = COALESCE(revoked_at, $2) WHERE token_hash = $1',
      [tokenHash, now],
    );
  }

  async revokeSessions(
    storeId: string,
    customerId: string,
    now: number,
    keepTokenHash?: string,
  ): Promise<void> {
    await this.pool.query(
      `UPDATE customer_sessions SET revoked_at = COALESCE(revoked_at, $3)
       WHERE store_id = $1 AND customer_id = $2 AND token_hash IS DISTINCT FROM $4`,
      [storeId, customerId, now, keepTokenHash ?? null],
    );
  }

  async expiredCustomers(storeId: string, before: number): Promise<string[]> {
    const { rows } = await this.pool.query<{ customer_id: string }>(
      `SELECT c.customer_id FROM customer_pii c
       WHERE c.store_id = $1 AND c.erased_at IS NULL
         AND COALESCE(
           (SELECT max(o.created_at) FROM order_contacts o
            WHERE o.store_id = c.store_id AND o.customer_id = c.customer_id),
           c.created_at) < $2
       ORDER BY c.created_at, c.customer_id`,
      [storeId, before],
    );
    return rows.map((r) => r.customer_id);
  }

  async expiredGuestOrders(storeId: string, before: number): Promise<string[]> {
    const { rows } = await this.pool.query<{ order_id: string }>(
      `SELECT order_id FROM order_contacts
       WHERE store_id = $1 AND customer_id IS NULL AND erased_at IS NULL AND created_at < $2
       ORDER BY created_at, order_id`,
      [storeId, before],
    );
    return rows.map((r) => r.order_id);
  }

  async eraseOrderContact(storeId: string, orderId: string, now: number): Promise<void> {
    await this.pool.query(
      `UPDATE order_contacts
       SET guest_name = NULL, guest_phone = NULL, erased_at = COALESCE(erased_at, $3)
       WHERE store_id = $1 AND order_id = $2 AND customer_id IS NULL`,
      [storeId, orderId, now],
    );
  }

  saveOrderContact(record: OrderContactRecord): Promise<boolean> {
    return this.insertIgnore('order_contacts', contactRow(record));
  }

  async findOrderContactByKey(
    storeId: string,
    idemHash: string,
  ): Promise<OrderContactRecord | undefined> {
    const { rows } = await this.pool.query(
      'SELECT * FROM order_contacts WHERE store_id = $1 AND idem_hash = $2',
      [storeId, idemHash],
    );
    return rows[0] ? contactFromRow(rows[0]) : undefined;
  }

  async orderContacts(storeId: string, orderIds: string[]): Promise<OrderContactRecord[]> {
    const { rows } = await this.pool.query(
      'SELECT * FROM order_contacts WHERE store_id = $1 AND order_id = ANY($2::text[])',
      [storeId, orderIds],
    );
    return rows.map(contactFromRow);
  }

  async lastOfDevice(storeId: string, deviceId: string): Promise<KiloEvent | undefined> {
    const { rows } = await this.pool.query<{ event: KiloEvent }>(
      'SELECT event FROM events WHERE store_id = $1 AND device_id = $2 ORDER BY seq DESC LIMIT 1',
      [storeId, deviceId],
    );
    return rows[0]?.event;
  }

  async monthClosures(storeId: string): Promise<KiloEvent[]> {
    const { rows } = await this.pool.query<{ event: KiloEvent }>(
      `SELECT event FROM events WHERE store_id = $1 AND event->>'type' = 'month.closed'
       ORDER BY server_seq`,
      [storeId],
    );
    return rows.map((r) => r.event);
  }

  async deviceEvents(storeId: string, deviceId: string): Promise<KiloEvent[]> {
    const { rows } = await this.pool.query<{ event: KiloEvent }>(
      'SELECT event FROM events WHERE store_id = $1 AND device_id = $2 ORDER BY seq',
      [storeId, deviceId],
    );
    return rows.map((r) => r.event);
  }

  async byDevice(storeId: string): Promise<Map<string, KiloEvent[]>> {
    const { rows } = await this.pool.query<{ device_id: string; event: KiloEvent }>(
      'SELECT device_id, event FROM events WHERE store_id = $1 ORDER BY device_id, seq',
      [storeId],
    );
    const out = new Map<string, KiloEvent[]>();
    for (const r of rows) {
      const list = out.get(r.device_id) ?? [];
      list.push(r.event);
      out.set(r.device_id, list);
    }
    return out;
  }
}
