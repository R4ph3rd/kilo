import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { runBackupCli } from './backup';
import type { ServerConfig } from './config';
import { PostgresRepository } from './postgres-repository';
import { roleOfUrl, runRestoreCli } from './restore';
import { TEST_DATABASE_URL, makeChain, newPostgresRepository } from './test-support';

const ADMIN_URL = process.env.KILO_TEST_ADMIN_DATABASE_URL;

describe('restore app role from the URL', () => {
  it('reads the role of a PostgreSQL URL, only when it is a plain identifier', () => {
    expect(roleOfUrl('postgres://my_app:pw@h/db')).toBe('my_app');
    expect(roleOfUrl('postgres://Bad%3Brole@h/db')).toBeUndefined();
    expect(roleOfUrl(undefined)).toBeUndefined();
  });

  it('refuses (exit 2, naming --app-role) when the configured app user is not a plain identifier', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const config: ServerConfig = {
        version: 1,
        databaseUrl: 'postgres://KiloApp:pw@127.0.0.1:1/db',
        migrationDatabaseUrl: 'postgres://kilo_owner:pw@127.0.0.1:1/db',
      };
      expect(await runRestoreCli(['x.jsonl'], {}, config)).toBe(2);
      const msg = err.mock.calls.map((c) => String(c[0])).join('\n');
      expect(msg).toContain('--app-role');
      expect(msg).toContain('KiloApp');
      // An explicit --app-role is accepted past this check (it then fails on the unreadable file).
      err.mockClear();
      expect(await runRestoreCli(['--app-role', 'kilo_app', 'missing.jsonl'], {}, config)).toBe(2);
      expect(err.mock.calls.map((c) => String(c[0])).join('\n')).toContain('backup unreadable');
    } finally {
      err.mockRestore();
    }
  });

  it('does not refuse --without-app-role for a non-plain configured user (N3: no grants are given)', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const config: ServerConfig = {
        version: 1,
        databaseUrl: 'postgres://KiloApp:pw@127.0.0.1:1/db',
        migrationDatabaseUrl: 'postgres://kilo_owner:pw@127.0.0.1:1/db',
      };
      // The role check is skipped: the run gets as far as reading the file (exit 2 "backup unreadable"),
      // and never reports the non-plain role name.
      expect(await runRestoreCli(['--without-app-role', 'missing.jsonl'], {}, config)).toBe(2);
      const msg = err.mock.calls.map((c) => String(c[0])).join('\n');
      expect(msg).toContain('backup unreadable');
      expect(msg).not.toContain('is not a plain role name');
      expect(msg).not.toContain('KiloApp');
    } finally {
      err.mockRestore();
      warn.mockRestore();
    }
  });
});

describe.skipIf(!ADMIN_URL || !TEST_DATABASE_URL)('restore with a custom application role', () => {
  const sfx = randomBytes(4).toString('hex');
  const database = `kilo_r_${sfx}`;
  const owner = `kilo_rown_${sfx}`;
  const app = `kilo_rapp_${sfx}`;
  let dir: string;
  const url = (user: string, database: string) => {
    const u = new URL(ADMIN_URL!);
    u.username = user;
    u.password = user;
    u.pathname = `/${database}`;
    return u.toString();
  };
  const admin = async (sql: string, db?: string) => {
    const u = new URL(ADMIN_URL!);
    if (db) u.pathname = `/${db}`;
    const c = new pg.Client({ connectionString: u.toString() });
    await c.connect();
    try {
      await c.query(sql);
    } finally {
      await c.end();
    }
  };

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'kilo-rr-'));
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
    await admin(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
    for (const r of [app, owner]) {
      const c = new pg.Client({ connectionString: ADMIN_URL });
      await c.connect();
      if ((await c.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [r])).rowCount) {
        await c.query(`DROP OWNED BY ${r}`);
        await c.query(`DROP ROLE ${r}`);
      }
      await c.end();
    }
  });

  it('replays the grants for the configured app role, then the server runs as that role and syncs', async () => {
    // A backup from a source database.
    const src = await newPostgresRepository();
    await src.addAll('S', await makeChain('A', 3));
    const schema = (await src.rawPool.query<{ s: string }>('SELECT current_schema() AS s')).rows[0]!
      .s;
    const srcUrl = new URL(TEST_DATABASE_URL!);
    srcUrl.searchParams.set('options', `-c search_path=${schema}`);
    const file = join(dir, 'b.jsonl');
    expect(
      await runBackupCli([file], { KILO_MIGRATION_DATABASE_URL: srcUrl.toString() }, null),
    ).toBe(0);

    // Target: custom roles, empty database (what the installer prepares).
    const config: ServerConfig = {
      version: 1,
      databaseUrl: url(app, database),
      migrationDatabaseUrl: url(owner, database),
    };
    // App role missing: refused, naming the configured role, nothing written.
    await admin(`CREATE ROLE ${owner} LOGIN PASSWORD '${owner}'`);
    await admin(`CREATE DATABASE ${database} OWNER ${owner}`);
    await admin(`GRANT USAGE, CREATE ON SCHEMA public TO ${owner}`, database);
    expect(await runRestoreCli([file], {}, config)).toBe(5);

    await admin(`CREATE ROLE ${app} LOGIN PASSWORD '${app}'`);
    await admin(`GRANT CONNECT ON DATABASE ${database} TO ${app}`);
    await admin(`GRANT USAGE ON SCHEMA public TO ${app}`, database);
    expect(await runRestoreCli([file], {}, config)).toBe(0);

    // The server runs as the app role and syncs; the role is append-only.
    const repo = new PostgresRepository({ connectionString: config.databaseUrl });
    try {
      const before = [...(await repo.byDevice('S')).values()].flat().length;
      expect(before).toBe(3);
      await repo.addAll('S', (await makeChain('B', 2)).slice());
      expect([...(await repo.byDevice('S')).values()].flat().length).toBe(5);
      await expect(repo.rawPool.query('UPDATE events SET hash = hash')).rejects.toMatchObject({
        code: '42501',
      });
    } finally {
      await repo.close();
    }
  });

  it('--app-role names the account explicitly and rejects a bad name', async () => {
    expect(await runRestoreCli(['--app-role', 'a;b', 'x.jsonl'], {}, null)).toBe(2);
    expect(await runRestoreCli(['--app-role'], {}, null)).toBe(2);
  });
});
