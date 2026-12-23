// CLI: `node dist/restore.js <file>` (pnpm --filter @kilo/server restore <file>).
// Same configuration as the server (env, then kilo-server.json / KILO_CONFIG); connects with the
// owner URL (KILO_MIGRATION_DATABASE_URL or the config's), else KILO_DATABASE_URL. Restores into an EMPTY database only.
// Exit codes: 0 ok, 1 invalid backup (or chain audit failed after restore), 2 usage,
// 3 database error, 4 target not empty (nothing was written), 5 application role missing (nothing
// was written; use --without-app-role for a deliberate single-account install).
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { auditEvents, type KiloEvent } from '@kilo/core';
import pg from 'pg';
import { configPath, readConfig, resolveDatabaseSettings, type ServerConfig } from './config.js';
import { ensureSoftwareVersion } from './version.js';
import {
  BACKUP_TABLES,
  BYTEA_COLUMNS,
  InvalidBackupError,
  JSON_COLUMNS,
  TABLE_NAMES,
  checkSchemaVersion,
  parseBackup,
  type BackupSnapshot,
} from './backup-format.js';
import { runMigrations } from './migrate.js';
import { IDENT_PATTERN, replayAppGrants } from './setup.js';
import { PostgresRepository } from './postgres-repository.js';
import type { ServerEventRepository } from './repository.js';
import { verifyDeviceChain } from './verify.js';

export class TargetNotEmptyError extends Error {}

export interface StoreAudit {
  storeId: string;
  eventCount: number;
  ok: boolean;
  problems: string[];
}

const RESTORE_LOCK = 702_029;

async function tablesWithData(q: pg.Pool | pg.PoolClient): Promise<string[]> {
  const found: string[] = [];
  for (const t of TABLE_NAMES) {
    const exists = await q.query<{ r: string | null }>('SELECT to_regclass($1) AS r', [t]);
    if (!exists.rows[0]?.r) continue;
    const { rows } = await q.query(`SELECT 1 FROM ${t} LIMIT 1`);
    if (rows.length > 0) found.push(t);
  }
  return found;
}

/** Inserts the snapshot into an empty PostgreSQL database (migrations are applied first). */
export async function restorePostgres(
  pool: pg.Pool,
  snapshot: BackupSnapshot,
  /** Application role to grant (as the installer does); `kilo_app` is covered by the migrations. */
  appRole: string = APP_ROLE,
): Promise<void> {
  await checkSchemaVersion(snapshot.migrations);
  const before = await tablesWithData(pool);
  if (before.length > 0) {
    throw new TargetNotEmptyError(`target database already holds Kilo data (${before.join(', ')})`);
  }
  await runMigrations(pool);
  if (appRole !== APP_ROLE) await replayAppGrants(pool, appRole);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [RESTORE_LOCK]);
    const now = await tablesWithData(client);
    if (now.length > 0) {
      throw new TargetNotEmptyError(`target database already holds Kilo data (${now.join(', ')})`);
    }
    for (const t of TABLE_NAMES) {
      const cols = BACKUP_TABLES[t];
      const marks = cols.map((c, i) =>
        JSON_COLUMNS.has(c)
          ? `$${i + 1}::jsonb`
          : BYTEA_COLUMNS.has(c)
            ? `decode($${i + 1}, 'base64')`
            : `$${i + 1}`,
      );
      const sql = `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${marks.join(', ')})`;
      for (const row of snapshot.tables[t]) {
        await client.query(
          sql,
          cols.map((c) => {
            const v = row[c];
            return JSON_COLUMNS.has(c) ? JSON.stringify(v) : v;
          }),
        );
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** FISCAL: chain audit of every store of the snapshot, run on the restored repository. */
export async function auditRestored(
  repo: ServerEventRepository,
  snapshot: BackupSnapshot,
): Promise<StoreAudit[]> {
  const stores = [...new Set(snapshot.tables.events.map((r) => r.store_id as string))].sort();
  const out: StoreAudit[] = [];
  for (const storeId of stores) {
    const byDevice = await repo.byDevice(storeId);
    const problems: string[] = [];
    let count = 0;
    const all: KiloEvent[] = [];
    for (const [deviceId, events] of byDevice) {
      count += events.length;
      all.push(...events);
      const r = await verifyDeviceChain(deviceId, events);
      if (!r.ok) problems.push(`${deviceId}: ${r.error?.reason ?? 'chain broken'}`);
    }
    const audit = await auditEvents(all);
    if (!audit.ok) {
      for (const i of audit.items)
        if (i.severity === 'blocking') problems.push(`[${i.check}] ${i.message}`);
      if (problems.length === 0) problems.push('audit reported blocking findings');
    }
    out.push({ storeId, eventCount: count, ok: problems.length === 0, problems });
  }
  return out;
}

export const APP_ROLE = 'kilo_app';

/** Statements the operator runs (as the PostgreSQL administrator) before restoring. */
export function missingRoleInstructions(appRole: string = APP_ROLE): string {
  return [
    `The application role "${appRole}" does not exist on this PostgreSQL server, so the append-only`,
    'grants of the Kilo migrations would be skipped and the server could not use the restored database.',
    'Nothing was written. Either run the guided installer first (Kilo app, « Installer le serveur du magasin »),',
    'or create the roles with the administrator account, then restore again:',
    "  CREATE ROLE kilo_owner LOGIN PASSWORD '<owner password>';",
    `  CREATE ROLE ${appRole} LOGIN PASSWORD '<app password>';`,
    '  CREATE DATABASE <database> OWNER kilo_owner;',
    `  GRANT CONNECT ON DATABASE <database> TO ${appRole};`,
    `  -- then, connected to <database>: GRANT USAGE ON SCHEMA public TO ${appRole};`,
    'For a deliberate single-account install, pass --without-app-role (grants are then skipped).',
  ].join('\n');
}

/** True when the application role exists (read-only check, run before anything is written). */
export async function appRoleExists(pool: pg.Pool, appRole: string = APP_ROLE): Promise<boolean> {
  const { rows } = await pool.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [appRole]);
  return rows.length > 0;
}

export const RESTORE_EXIT = {
  ok: 0,
  invalid: 1,
  usage: 2,
  database: 3,
  notEmpty: 4,
  appRoleMissing: 5,
} as const;

/** Role named in a PostgreSQL URL, when it is a plain identifier the grants can be built for. */
export function roleOfUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const user = decodeURIComponent(new URL(raw).username);
    return IDENT_PATTERN.test(user) ? user : undefined;
  } catch {
    return undefined;
  }
}

function rawUserOfUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    return decodeURIComponent(new URL(raw).username) || undefined;
  } catch {
    return undefined;
  }
}

const USAGE =
  'usage: restore [--without-app-role] [--app-role <name>] <file>   (same configuration as the server: env, then kilo-server.json)';

export async function runRestoreCli(
  argv: string[],
  env: Record<string, string | undefined> = process.env,
  /** Config file content; `undefined` reads it from disk, `null` means no file. */
  fileConfig?: ServerConfig | null,
): Promise<number> {
  const withoutAppRole = argv.includes('--without-app-role');
  const flag = argv.indexOf('--app-role');
  const flagValue = flag >= 0 ? argv[flag + 1] : undefined;
  if (flag >= 0 && (flagValue === undefined || !IDENT_PATTERN.test(flagValue))) {
    console.error(`${USAGE}\nERROR: --app-role needs a role name ([a-z_][a-z0-9_]*)`);
    return RESTORE_EXIT.usage;
  }
  const positional = argv.filter((a, i) => !(flag >= 0 && (i === flag || i === flag + 1)));
  const file = positional.filter((a) => a !== '--' && a !== '--without-app-role')[0];
  let config: ServerConfig | undefined;
  try {
    config =
      fileConfig === undefined ? await readConfig(configPath(env)) : (fileConfig ?? undefined);
  } catch (err) {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    return RESTORE_EXIT.usage;
  }
  const settings = resolveDatabaseSettings(env, config);
  const url = settings.ownerUrl;
  // App account: the flag, else the user of the configured application URL, else kilo_app.
  // A single-account install (same user for both URLs) keeps the default.
  // Only checked when grants will be given: --without-app-role skips them, so the name is not needed.
  const urlRole = roleOfUrl(settings.appUrl);
  const rawAppUser = rawUserOfUrl(settings.appUrl);
  if (
    !withoutAppRole &&
    flagValue === undefined &&
    urlRole === undefined &&
    rawAppUser &&
    rawAppUser !== rawUserOfUrl(settings.ownerUrl)
  ) {
    console.error(
      `${USAGE}\nERROR: the configured application user "${rawAppUser}" is not a plain role name ([a-z_][a-z0-9_]*). Nothing was written. Pass --app-role <name> to choose the account that receives the grants.`,
    );
    return RESTORE_EXIT.usage;
  }
  const appRole =
    flagValue ?? (urlRole && urlRole !== roleOfUrl(settings.ownerUrl) ? urlRole : APP_ROLE);
  if (!file || file.startsWith('--') || !url) {
    console.error(
      USAGE +
        (url ? '' : '\nERROR: no database configured (KILO_DATABASE_URL or kilo-server.json)'),
    );
    return RESTORE_EXIT.usage;
  }
  if (env === process.env) ensureSoftwareVersion();
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    console.error(`ERROR: backup unreadable: ${file}`);
    return RESTORE_EXIT.usage;
  }
  let parsed: ReturnType<typeof parseBackup>;
  try {
    parsed = parseBackup(text);
    await checkSchemaVersion(parsed.snapshot.migrations);
  } catch (err) {
    console.error(`ERROR: invalid backup: ${(err as Error).message}`);
    return RESTORE_EXIT.invalid;
  }
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  const repo = new PostgresRepository({ connectionString: url });
  try {
    if (!withoutAppRole && !(await appRoleExists(pool, appRole))) {
      console.error(`ERROR: ${missingRoleInstructions(appRole)}`);
      return RESTORE_EXIT.appRoleMissing;
    }
    if (withoutAppRole)
      console.warn(`WARNING: --without-app-role: grants to ${appRole} are skipped.`);
    await restorePostgres(pool, parsed.snapshot, withoutAppRole ? APP_ROLE : appRole);
    console.log(`restored from ${file} (created ${parsed.manifest.createdAt})`);
    for (const [t, n] of Object.entries(parsed.manifest.counts)) console.log(`  ${t}: ${n}`);
    const audits = await auditRestored(repo, parsed.snapshot);
    for (const a of audits) {
      console.log(`  store ${a.storeId}: ${a.eventCount} events, audit ${a.ok ? 'OK' : 'FAILED'}`);
      for (const p of a.problems) console.error(`    ${p}`);
    }
    return audits.every((a) => a.ok) ? RESTORE_EXIT.ok : RESTORE_EXIT.invalid;
  } catch (err) {
    if (err instanceof TargetNotEmptyError) {
      console.error(`ERROR: ${err.message}. Nothing was written.`);
      return RESTORE_EXIT.notEmpty;
    }
    if (err instanceof InvalidBackupError) {
      console.error(`ERROR: invalid backup: ${err.message}`);
      return RESTORE_EXIT.invalid;
    }
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    return RESTORE_EXIT.database;
  } finally {
    await repo.close();
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runRestoreCli(process.argv.slice(2));
}
