import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { runBackupCli } from './backup';
import { parseBackup } from './backup-format';
import type { ServerConfig } from './config';
import { runRestoreCli } from './restore';
import { TEST_DATABASE_URL, makeChain, newPostgresRepository } from './test-support';

const BAD_APP_URL = 'postgres://kilo_app:nope@127.0.0.1:1/kilo';

function inSchema(schema: string): string {
  const u = new URL(TEST_DATABASE_URL!);
  u.searchParams.set('options', `-c search_path=${schema}`);
  return u.toString();
}

async function schemaOf(pool: pg.Pool): Promise<string> {
  return (await pool.query<{ s: string }>('SELECT current_schema() AS s')).rows[0]!.s;
}

describe.skipIf(!TEST_DATABASE_URL)('backup and restore CLIs on PostgreSQL', () => {
  let dir: string;
  const extraSchemas: string[] = [];
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'kilo-cli-'));
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    try {
      for (const s of extraSchemas) await admin.query(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
    } finally {
      await admin.end();
    }
    vi.restoreAllMocks();
  });

  async function newEmptySchema(): Promise<string> {
    const schema = `t_${randomBytes(6).toString('hex')}`;
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
    } finally {
      await admin.end();
    }
    extraSchemas.push(schema);
    return schema;
  }

  it('backup reads the owner URL from the config file, never the application URL', async () => {
    const repo = await newPostgresRepository();
    await repo.addAll('S', await makeChain('A', 3));
    const owner = inSchema(await schemaOf(repo.rawPool));
    const config: ServerConfig = {
      version: 1,
      databaseUrl: BAD_APP_URL,
      migrationDatabaseUrl: owner,
    };
    const out = join(dir, 'b1.jsonl');
    expect(await runBackupCli([out], {}, config)).toBe(0);
    expect(parseBackup(await readFile(out, 'utf8')).manifest.counts.events).toBe(3);
    // Env owner URL wins; KILO_DATABASE_URL alone is the fallback.
    const out2 = join(dir, 'b2.jsonl');
    expect(await runBackupCli([out2], { KILO_MIGRATION_DATABASE_URL: owner }, null)).toBe(0);
    const out3 = join(dir, 'b3.jsonl');
    expect(await runBackupCli([out3], { KILO_DATABASE_URL: owner }, null)).toBe(0);
  });

  it('backup follows KILO_CONFIG on disk', async () => {
    const repo = await newPostgresRepository();
    const owner = inSchema(await schemaOf(repo.rawPool));
    const cfg = join(dir, 'kilo-server.json');
    await writeFile(
      cfg,
      JSON.stringify({ version: 1, databaseUrl: BAD_APP_URL, migrationDatabaseUrl: owner }),
    );
    expect(await runBackupCli([join(dir, 'b4.jsonl')], { KILO_CONFIG: cfg })).toBe(0);
  });

  async function makeBackup(): Promise<string> {
    const repo = await newPostgresRepository();
    await repo.addAll('S', await makeChain('A', 3));
    const out = join(dir, `src-${randomBytes(4).toString('hex')}.jsonl`);
    expect(
      await runBackupCli(
        [out],
        { KILO_DATABASE_URL: inSchema(await schemaOf(repo.rawPool)) },
        null,
      ),
    ).toBe(0);
    return out;
  }

  async function appRoleAbsent(): Promise<boolean> {
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    try {
      return (
        (await admin.query("SELECT 1 FROM pg_roles WHERE rolname = 'kilo_app'")).rowCount === 0
      );
    } finally {
      await admin.end();
    }
  }

  it('restore refuses before writing anything when kilo_app does not exist', async (ctx) => {
    if (!(await appRoleAbsent())) ctx.skip();
    const file = await makeBackup();
    const schema = await newEmptySchema();
    const url = inSchema(schema);
    expect(await runRestoreCli([file], { KILO_MIGRATION_DATABASE_URL: url }, null)).toBe(5);
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    try {
      const { rows } = await admin.query(
        'SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = $1',
        [schema],
      );
      expect(rows[0].n).toBe(0);
    } finally {
      await admin.end();
    }
  });

  it('restore with --without-app-role proceeds and the chain audit passes', async (ctx) => {
    if (!(await appRoleAbsent())) ctx.skip();
    const file = await makeBackup();
    const url = inSchema(await newEmptySchema());
    expect(
      await runRestoreCli(['--without-app-role', file], { KILO_MIGRATION_DATABASE_URL: url }, null),
    ).toBe(0);
    // Now non-empty: second restore is refused (4), still nothing overwritten.
    expect(
      await runRestoreCli(['--without-app-role', file], { KILO_MIGRATION_DATABASE_URL: url }, null),
    ).toBe(4);
  });
});
