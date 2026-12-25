// Backup file format and the in-memory side of backup and restore (K-PLT-056).
// Format: line 1 = manifest (canonical JSON), then one canonical JSON line per row:
// {"row":{...},"t":"<table>"}. `contentSha256` covers every line after the manifest, each
// followed by "\n". The file holds the server signing PRIVATE key and device token hashes:
// protect it like the database (encryption and off-site copy are the operator's job, M5-3).
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { canonicalJson } from '@kilo/core';
import { MIGRATIONS_DIR } from './migrate.js';
import type { MemoryServerEventRepository } from './repository.js';

export const BACKUP_FORMAT = 'kilo-backup';
export const BACKUP_VERSION = 1;

/** Tables in insertion order, with their columns (also the whitelist used by restore). */
export const BACKUP_TABLES = {
  events: ['store_id', 'server_seq', 'event_id', 'device_id', 'seq', 'hash', 'prev_hash', 'event'],
  pairing_codes: [
    'code_hash',
    'store_id',
    'device_id',
    'label',
    'role',
    'expires_at',
    'consumed_at',
  ],
  device_tokens: [
    'token_hash',
    'store_id',
    'device_id',
    'label',
    'role',
    'created_at',
    'revoked_at',
  ],
  server_keys: ['slot', 'public_jwk', 'private_jwk', 'created_at'],
  month_archives: ['store_id', 'month', 'event_count', 'created_at', 'manifest_signature', 'file'],
  device_month_archives: [
    'store_id',
    'device_id',
    'month',
    'event_count',
    'created_at',
    'manifest_signature',
    'file',
  ],
  // K-PLT-117: `bytes` is base64 text in the backup (bytea in the database).
  storefront_images: [
    'id',
    'sha256',
    'content_type',
    'bytes',
    'width',
    'height',
    'created_at',
    'created_by',
  ],
  // K-PLT-132: personal data (M9). The backup holds it: protect the file like the database.
  customer_pii: [
    'customer_id',
    'store_id',
    'display_name',
    'phone',
    'email',
    'password_hash',
    'consent_at',
    'created_at',
    'erased_at',
  ],
  customer_sessions: [
    'token_hash',
    'store_id',
    'customer_id',
    'created_at',
    'expires_at',
    'revoked_at',
  ],
  order_contacts: [
    'store_id',
    'order_id',
    'customer_id',
    'guest_name',
    'guest_phone',
    'consent_at',
    'created_at',
    'erased_at',
    'idem_hash',
    'request_hash',
  ],
} as const;

/** Tables added after format version 1 shipped: absent from older backups means no row. */
const LATER_TABLES = new Set<string>([
  'storefront_images',
  'customer_pii',
  'customer_sessions',
  'order_contacts',
]);

/** Columns whose database type is bytea: base64 text in the backup file. */
export const BYTEA_COLUMNS = new Set(['bytes']);

export type BackupTable = keyof typeof BACKUP_TABLES;
export const TABLE_NAMES = Object.keys(BACKUP_TABLES) as BackupTable[];
/** Columns holding jsonb. */
export const JSON_COLUMNS = new Set(['event', 'public_jwk', 'private_jwk']);

export type Row = Record<string, unknown>;
export interface MigrationInfo {
  name: string;
  checksum: string;
}
export interface BackupSnapshot {
  migrations: MigrationInfo[];
  tables: Record<BackupTable, Row[]>;
}

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  softwareVersion: string;
  migrations: MigrationInfo[];
  counts: Record<BackupTable, number>;
  contentSha256: string;
}

/** The backup is unusable (exit code 1). */
export class InvalidBackupError extends Error {}

export const emptyTables = (): Record<BackupTable, Row[]> =>
  Object.fromEntries(TABLE_NAMES.map((t) => [t, [] as Row[]])) as Record<BackupTable, Row[]>;

/** Migration files shipped with this server build, with their checksums. */
export async function localMigrations(dir: URL = MIGRATIONS_DIR): Promise<MigrationInfo[]> {
  const files = (await readdir(dir)).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
  return Promise.all(
    files.map(async (name) => ({
      name,
      checksum: createHash('sha256')
        .update(await readFile(new URL(name, dir), 'utf8'))
        .digest('hex'),
    })),
  );
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export function serializeBackup(
  snapshot: BackupSnapshot,
  meta: { createdAt?: string; softwareVersion?: string } = {},
): string {
  const lines: string[] = [];
  const counts = {} as Record<BackupTable, number>;
  for (const t of TABLE_NAMES) {
    counts[t] = snapshot.tables[t].length;
    for (const row of snapshot.tables[t]) lines.push(canonicalJson({ t, row }));
  }
  const body = lines.map((l) => `${l}\n`).join('');
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: meta.createdAt ?? new Date().toISOString(),
    softwareVersion: meta.softwareVersion ?? process.env.KILO_SOFTWARE_VERSION ?? 'dev',
    migrations: snapshot.migrations,
    counts,
    contentSha256: sha256(body),
  };
  return `${canonicalJson(manifest)}\n${body}`;
}

/** Parses and verifies (format, checksum, counts, columns). Throws InvalidBackupError. */
export function parseBackup(text: string): { manifest: BackupManifest; snapshot: BackupSnapshot } {
  const nl = text.indexOf('\n');
  if (nl < 0) throw new InvalidBackupError('backup is empty or truncated');
  let manifest: BackupManifest;
  try {
    manifest = JSON.parse(text.slice(0, nl)) as BackupManifest;
  } catch {
    throw new InvalidBackupError('manifest line is not valid JSON');
  }
  if (manifest?.format !== BACKUP_FORMAT) throw new InvalidBackupError('not a Kilo backup');
  if (manifest.version !== BACKUP_VERSION) {
    throw new InvalidBackupError(`unsupported backup version ${String(manifest.version)}`);
  }
  const body = text.slice(nl + 1);
  if (sha256(body) !== manifest.contentSha256) {
    throw new InvalidBackupError('checksum mismatch: the backup is corrupted or was modified');
  }
  if (body !== '' && !body.endsWith('\n')) throw new InvalidBackupError('backup is truncated');
  const tables = emptyTables();
  for (const line of body === '' ? [] : body.slice(0, -1).split('\n')) {
    let parsed: { t?: unknown; row?: unknown };
    try {
      parsed = JSON.parse(line) as typeof parsed;
    } catch {
      throw new InvalidBackupError('a data line is not valid JSON');
    }
    const t = parsed.t as BackupTable;
    if (typeof t !== 'string' || !Object.hasOwn(BACKUP_TABLES, t)) {
      throw new InvalidBackupError(`unknown table ${String(parsed.t)}`);
    }
    const row = parsed.row as Row;
    if (typeof row !== 'object' || row === null || Array.isArray(row)) {
      throw new InvalidBackupError(`bad row in ${t}`);
    }
    // Backups made before migration 0006 have no `role`: those devices were managers.
    if ((t === 'pairing_codes' || t === 'device_tokens') && !('role' in row)) row.role = 'manager';
    const cols = Object.keys(row).sort().join(',');
    if (cols !== [...BACKUP_TABLES[t]].sort().join(',')) {
      throw new InvalidBackupError(`unexpected columns in ${t}`);
    }
    tables[t].push(row);
  }
  for (const t of TABLE_NAMES) {
    // Backups made before migrations 0007 and 0008 have no count for the newer tables.
    const expected = manifest.counts?.[t] ?? (LATER_TABLES.has(t) ? 0 : undefined);
    if (expected !== tables[t].length) {
      throw new InvalidBackupError(`row count mismatch for ${t}`);
    }
  }
  if (!Array.isArray(manifest.migrations)) throw new InvalidBackupError('migrations missing');
  return { manifest, snapshot: { migrations: manifest.migrations, tables } };
}

/** Schema version check: every migration of the backup must be known here, unchanged. */
export async function checkSchemaVersion(
  migrations: MigrationInfo[],
  known?: MigrationInfo[],
): Promise<void> {
  const local = new Map((known ?? (await localMigrations())).map((m) => [m.name, m.checksum]));
  for (const m of migrations) {
    const have = local.get(m.name);
    if (have === undefined) {
      throw new InvalidBackupError(
        `backup schema ${m.name} is newer than this server: update the server before restoring`,
      );
    }
    if (have !== m.checksum)
      throw new InvalidBackupError(`migration ${m.name} differs from this server`);
  }
}

/** Snapshot of the in-memory repository (tests, dev). */
export async function snapshotMemory(repo: MemoryServerEventRepository): Promise<BackupSnapshot> {
  return {
    migrations: await localMigrations(),
    tables: { ...emptyTables(), ...(repo.exportRows() as Record<BackupTable, Row[]>) },
  };
}

/** Loads a snapshot into an empty in-memory repository. Throws when it is not empty. */
export async function restoreMemory(
  repo: MemoryServerEventRepository,
  snapshot: BackupSnapshot,
): Promise<void> {
  await checkSchemaVersion(snapshot.migrations);
  repo.importRows(snapshot.tables);
}
