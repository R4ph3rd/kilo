import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import type { Pool } from 'pg';

export const MIGRATIONS_DIR = new URL('../migrations/', import.meta.url);

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

const NAME = /^\d{4}_[a-z0-9_]+\.sql$/;
/** Arbitrary constant: serialises concurrent boots of several server instances. */
const LOCK_KEY = 702_028;

/**
 * Applies the `NNNN_name.sql` files in order. Each file runs in its own transaction together
 * with its `schema_migrations` row. Forward-only: an applied file whose content changed is an error.
 */
export async function runMigrations(
  pool: Pool,
  dir: URL | string = MIGRATIONS_DIR,
): Promise<MigrationResult> {
  const base = typeof dir === 'string' ? pathToFileURL(dir.endsWith('/') ? dir : `${dir}/`) : dir;
  const files = (await readdir(base)).filter((f) => NAME.test(f)).sort();
  const client = await pool.connect();
  const result: MigrationResult = { applied: [], skipped: [] };
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    try {
      await client.query(
        `CREATE TABLE IF NOT EXISTS schema_migrations (
           name text PRIMARY KEY,
           checksum text NOT NULL,
           applied_at timestamptz NOT NULL DEFAULT now()
         )`,
      );
      const done = new Map<string, string>(
        (
          await client.query<{ name: string; checksum: string }>(
            'SELECT name, checksum FROM schema_migrations',
          )
        ).rows.map((r) => [r.name, r.checksum]),
      );
      for (const file of files) {
        const sql = await readFile(new URL(file, base), 'utf8');
        const checksum = createHash('sha256').update(sql).digest('hex');
        const known = done.get(file);
        if (known !== undefined) {
          if (known !== checksum) {
            throw new Error(`Migration ${file} was modified after being applied`);
          }
          result.skipped.push(file);
          continue;
        }
        try {
          await client.query('BEGIN');
          await client.query(sql);
          await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [
            file,
            checksum,
          ]);
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          throw new Error(`Migration ${file} failed: ${(err as Error).message}`, { cause: err });
        }
        result.applied.push(file);
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]);
    }
  } finally {
    client.release();
  }
  return result;
}
