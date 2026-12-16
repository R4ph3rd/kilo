// CLI: `node dist/backup.js <file>` (pnpm --filter @kilo/server backup <file>).
// Reads KILO_DATABASE_URL. Exit codes: 0 ok, 1 failure (database unreadable, file exists),
// 2 usage. The file is created with mode 0600 and never overwritten (invariant 10).
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import {
  BACKUP_TABLES,
  TABLE_NAMES,
  emptyTables,
  serializeBackup,
  type BackupSnapshot,
  type BackupTable,
} from './backup-format.js';

pg.types.setTypeParser(20, (v) => Number(v));

const ORDER: Record<BackupTable, string> = {
  events: 'store_id, server_seq',
  pairing_codes: 'code_hash',
  device_tokens: 'token_hash',
  server_keys: 'slot',
  month_archives: 'store_id, month',
  device_month_archives: 'store_id, device_id, month',
};

/** One REPEATABLE READ read-only transaction: a consistent snapshot of every Kilo table. */
export async function snapshotPostgres(pool: pg.Pool): Promise<BackupSnapshot> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const migrations = (
      await client.query<{ name: string; checksum: string }>(
        'SELECT name, checksum FROM schema_migrations ORDER BY name',
      )
    ).rows;
    const tables = emptyTables();
    for (const t of TABLE_NAMES) {
      const cols = BACKUP_TABLES[t].join(', ');
      tables[t] = (await client.query(`SELECT ${cols} FROM ${t} ORDER BY ${ORDER[t]}`))
        .rows as Record<string, unknown>[];
    }
    await client.query('COMMIT');
    return { migrations, tables };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export const BACKUP_EXIT = { ok: 0, failed: 1, usage: 2 } as const;
const USAGE = 'usage: backup <file>   (reads KILO_DATABASE_URL)';

export async function runBackupCli(
  argv: string[],
  env: Record<string, string | undefined> = process.env,
): Promise<number> {
  const file = argv.filter((a) => a !== '--')[0];
  const url = env.KILO_DATABASE_URL;
  if (!file || file.startsWith('--') || !url) {
    console.error(USAGE + (url ? '' : '\nERROR: KILO_DATABASE_URL is not set'));
    return BACKUP_EXIT.usage;
  }
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  try {
    const snapshot = await snapshotPostgres(pool);
    const text = serializeBackup(snapshot);
    await writeFile(file, text, { flag: 'wx', mode: 0o600 });
    const manifest = JSON.parse(text.slice(0, text.indexOf('\n'))) as {
      counts: Record<string, number>;
      contentSha256: string;
    };
    console.log(`backup written: ${file}`);
    for (const [t, n] of Object.entries(manifest.counts)) console.log(`  ${t}: ${n}`);
    console.log(`sha256: ${manifest.contentSha256}`);
    return BACKUP_EXIT.ok;
  } catch (err) {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    return BACKUP_EXIT.failed;
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runBackupCli(process.argv.slice(2));
}
