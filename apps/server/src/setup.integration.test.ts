import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { MemoryServerEventRepository } from './repository';
import { SetupController, generateSecret } from './setup';
import { switchableRepository } from './switchable-repository';

/**
 * Superuser of a throwaway test cluster. Locally: `scripts/dev-postgres.sh`, then
 * `sudo -u postgres psql -c "CREATE ROLE kilo_setup_admin SUPERUSER LOGIN PASSWORD 'kilo_setup_admin'"`
 * and export KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres
 */
const ADMIN_URL = process.env.KILO_TEST_ADMIN_DATABASE_URL;
if (!ADMIN_URL) {
  console.warn(
    '[kilo/server] KILO_TEST_ADMIN_DATABASE_URL is not set: installer integration test SKIPPED.',
  );
}

describe.skipIf(!ADMIN_URL)('guided install on PostgreSQL', () => {
  const suffix = randomBytes(4).toString('hex');
  const names = {
    database: `kilo_t_${suffix}`,
    ownerRole: `kilo_owner_${suffix}`,
    appRole: `kilo_app_${suffix}`,
  };

  afterAll(async () => {
    // Throwaway objects created by this test only. Drop the database first, then anything the
    // roles still own or are granted in the administrator's database, then the roles.
    const c = new pg.Client({ connectionString: ADMIN_URL });
    await c.connect();
    await c.query(`DROP DATABASE IF EXISTS ${names.database} WITH (FORCE)`);
    for (const role of [names.appRole, names.ownerRole]) {
      const exists = await c.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role]);
      if (exists.rowCount === 0) continue;
      await c.query(`DROP OWNED BY ${role}`);
      await c.query(`DROP ROLE ${role}`);
    }
    await c.end();
  });

  it('prechecks, plans, applies idempotently, switches live, and enforces append-only', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'kilo-install-'));
    const configPath = join(dir, 'kilo-server.json');
    const repository = switchableRepository(new MemoryServerEventRepository());
    const setup = new SetupController({
      configPath,
      configured: false,
      repository,
      version: 't',
      port: 3000,
      token: generateSecret(),
    });
    const app = buildApp({ repository, setup });
    const auth = { authorization: `Bearer ${setup.token}` };
    const post = (url: string, payload: unknown) =>
      app.inject({ method: 'POST', url, headers: auth, payload: payload as object });

    const pre = (await post('/setup/precheck', { adminUrl: ADMIN_URL, ...names })).json();
    expect(pre.ok).toBe(true);
    const lvl = (id: string) => pre.items.find((i: { id: string }) => i.id === id).level;
    expect(lvl('version')).toBe('ok');
    expect(lvl('databaseExists')).toBe('ok');
    expect(lvl('ownerRoleExists')).toBe('ok');

    const plan = (
      await post('/setup/plan', { mode: 'recommended', adminUrl: ADMIN_URL, ...names })
    ).json();
    const res = await post('/setup/apply', { plan, adminUrl: ADMIN_URL });
    expect(res.statusCode, res.body).toBe(200);
    const out = res.json();
    expect(out.restartRequired).toBe(false);
    expect(out.adminToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(out.pairingCode.code).toHaveLength(8);
    expect(out.steps.every((s: { status: string }) => s.status !== 'failed')).toBe(true);

    // Config file: 0600, no admin password.
    expect((await stat(configPath)).mode & 0o777).toBe(0o600);
    const cfg = await readFile(configPath, 'utf8');
    const adminPw = new URL(ADMIN_URL!).password;
    expect(cfg).not.toContain(adminPw);
    expect(JSON.parse(cfg).databaseUrl).toContain(names.appRole);

    // Now configured: setup refused, status says so; admin token works; pairing code works.
    expect(
      (await post('/setup/plan', { mode: 'custom', appUrl: 'postgres://a@h/d' })).statusCode,
    ).toBe(403);
    expect((await app.inject({ url: '/setup/status' })).json().configured).toBe(true);
    const code = await app.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      headers: { authorization: `Bearer ${out.adminToken}` },
      payload: { storeId: 'S' },
    });
    expect(code.statusCode).toBe(200);
    const paired = await app.inject({
      method: 'POST',
      url: '/pair',
      payload: { code: out.pairingCode.code },
    });
    expect(paired.statusCode).toBe(200);

    // The app account is append-only; the owner owns the schema.
    const appPool = new pg.Pool({ connectionString: JSON.parse(cfg).databaseUrl });
    await expect(appPool.query('UPDATE events SET hash = hash')).rejects.toMatchObject({
      code: '42501',
    });
    await expect(appPool.query('DELETE FROM events')).rejects.toMatchObject({ code: '42501' });
    await expect(appPool.query('CREATE TABLE x (a int)')).rejects.toMatchObject({ code: '42501' });
    await appPool.end();

    // Idempotent re-run (fresh controller, as after a restart in setup mode): resumes, no failure.
    const again = new SetupController({
      configPath: join(dir, 'again.json'),
      configured: false,
      repository: switchableRepository(new MemoryServerEventRepository()),
      version: 't',
      port: 3000,
      token: 'x',
    });
    const app2 = buildApp({ repository: again.opts.repository, setup: again });
    const r2 = await app2.inject({
      method: 'POST',
      url: '/setup/apply',
      headers: { authorization: 'Bearer x' },
      payload: { plan, adminUrl: ADMIN_URL },
    });
    expect(r2.statusCode, r2.body).toBe(200);
    const steps = r2.json().steps as { id: string; status: string }[];
    expect(steps.find((s) => s.id === 'createDatabase')!.status).toBe('skipped');
  });

  it('asks for a restart instead of switching when the in-memory repository holds data', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'kilo-install-'));
    const repository = switchableRepository(new MemoryServerEventRepository());
    await repository.savePairingCode({ codeHash: 'h', storeId: 'S', deviceId: 'D', expiresAt: 1 });
    const setup = new SetupController({
      configPath: join(dir, 'k.json'),
      configured: false,
      repository,
      version: 't',
      port: 3000,
      token: 'y',
    });
    const app = buildApp({ repository, setup });
    const plan = (
      await app.inject({
        method: 'POST',
        url: '/setup/plan',
        headers: { authorization: 'Bearer y' },
        payload: { mode: 'recommended', adminUrl: ADMIN_URL, ...names },
      })
    ).json();
    const r = await app.inject({
      method: 'POST',
      url: '/setup/apply',
      headers: { authorization: 'Bearer y' },
      payload: { plan, adminUrl: ADMIN_URL },
    });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().restartRequired).toBe(true);
    expect(repository.dirty).toBe(true); // still the in-memory one
  });

  it('reports a failed step clearly and deletes nothing', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'kilo-install-'));
    const repository = switchableRepository(new MemoryServerEventRepository());
    const setup = new SetupController({
      configPath: join(dir, 'k.json'),
      configured: false,
      repository,
      version: 't',
      port: 3000,
      token: 'z',
    });
    const app = buildApp({ repository, setup });
    const plan = (
      await app.inject({
        method: 'POST',
        url: '/setup/plan',
        headers: { authorization: 'Bearer z' },
        payload: { mode: 'recommended', adminUrl: 'postgres://u:p@127.0.0.1:1/postgres', ...names },
      })
    ).json();
    const r = await app.inject({
      method: 'POST',
      url: '/setup/apply',
      headers: { authorization: 'Bearer z' },
      payload: { plan, adminUrl: 'postgres://u:p@127.0.0.1:1/postgres' },
    });
    expect(r.statusCode).toBe(500);
    expect(r.json()).toMatchObject({ error: 'apply_failed', failedStep: 'precheck' });
    expect((await app.inject({ url: '/setup/status' })).json().configured).toBe(false);
  });

  it('applies nothing outside the target database', async () => {
    // Runs after the install test (file order): the admin database must hold no trace of the roles.
    const c = new pg.Client({ connectionString: ADMIN_URL });
    await c.connect();
    const r = await c.query(
      `SELECT count(*)::int AS n FROM pg_shdepend s JOIN pg_roles r ON r.oid = s.refobjid
        WHERE r.rolname = ANY($1) AND s.dbid = (SELECT oid FROM pg_database WHERE datname = current_database())`,
      [[names.appRole, names.ownerRole]],
    );
    await c.end();
    expect(r.rows[0].n).toBe(0);
  });
});
