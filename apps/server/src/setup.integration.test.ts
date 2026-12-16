import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { MemoryServerEventRepository } from './repository';
import { SetupController, buildPlan, generateSecret, verifyAppendOnly } from './setup';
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
    // Unreachable administrator: the role inspection fails closed, so plan and apply answer 400
    // before any step runs (the precheck step still reports connection failures on its own route).
    const unreachable = 'postgres://u:p@127.0.0.1:1/postgres';
    const planRes = await app.inject({
      method: 'POST',
      url: '/setup/plan',
      headers: { authorization: 'Bearer z' },
      payload: { mode: 'recommended', adminUrl: unreachable, ...names },
    });
    expect(planRes.statusCode).toBe(400);
    expect(planRes.json().reason).toContain('role inspection failed');
    const built = buildPlan({ mode: 'recommended', adminUrl: unreachable, ...names }, 3000);
    if (!('plan' in built)) throw new Error('plan expected');
    const r = await app.inject({
      method: 'POST',
      url: '/setup/apply',
      headers: { authorization: 'Bearer z' },
      payload: { plan: built.plan, adminUrl: unreachable },
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().reason).toContain('role inspection failed');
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

  describe('append-only verification and role safety', () => {
    const sfx = randomBytes(4).toString('hex');
    const nm = {
      database: `kilo_v_${sfx}`,
      ownerRole: `kilo_vown_${sfx}`,
      appRole: `kilo_vapp_${sfx}`,
    };
    let appUrl = '';
    let ownerUrl = '';

    afterAll(async () => {
      const c = new pg.Client({ connectionString: ADMIN_URL });
      await c.connect();
      await c.query(`DROP DATABASE IF EXISTS ${nm.database} WITH (FORCE)`);
      for (const role of [nm.appRole, nm.ownerRole, `kilo_big_${sfx}`]) {
        if ((await c.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role])).rowCount === 0) {
          continue;
        }
        await c.query(`DROP OWNED BY ${role}`);
        await c.query(`DROP ROLE ${role}`);
      }
      await c.end();
    });

    async function controller() {
      const dir = await mkdtemp(join(tmpdir(), 'kilo-install-'));
      const repository = switchableRepository(new MemoryServerEventRepository());
      const setup = new SetupController({
        configPath: join(dir, 'k.json'),
        configured: false,
        repository,
        version: 't',
        port: 3000,
        token: 'v',
      });
      const app = buildApp({ repository, setup });
      const post = (url: string, payload: unknown) =>
        app.inject({
          method: 'POST',
          url,
          headers: { authorization: 'Bearer v' },
          payload: payload as object,
        });
      return { post, configPath: join(dir, 'k.json') };
    }

    it('installs, then an extra UPDATE grant makes apply fail at verifyAppendOnly', async () => {
      const { post, configPath } = await controller();
      const plan = (
        await post('/setup/plan', { mode: 'recommended', adminUrl: ADMIN_URL, ...nm })
      ).json();
      const ok = await post('/setup/apply', { plan, adminUrl: ADMIN_URL });
      expect(ok.statusCode, ok.body).toBe(200);
      const cfg = JSON.parse(await readFile(configPath, 'utf8'));
      appUrl = cfg.databaseUrl;
      ownerUrl = cfg.migrationDatabaseUrl;

      // The good account passes.
      await expect(verifyAppendOnly(appUrl, false)).resolves.toContain('cannot UPDATE');

      // Give the app role UPDATE on events (as the owner of the table).
      const owner = new pg.Client({ connectionString: ownerUrl });
      await owner.connect();
      await owner.query(`GRANT UPDATE ON events TO ${nm.appRole}`);
      await owner.end();

      await expect(verifyAppendOnly(appUrl, false)).rejects.toThrow(/can run: UPDATE/);
      const custom = await controller();
      const r = await custom.post('/setup/apply', {
        plan: {
          mode: 'custom',
          storeId: 'store-1',
          port: 3000,
          appUrl,
          migrationUrl: ownerUrl,
          singleAccount: false,
          items: [],
        },
      });
      expect(r.statusCode).toBe(500);
      expect(r.json()).toMatchObject({ error: 'apply_failed', failedStep: 'verifyAppendOnly' });

      const owner2 = new pg.Client({ connectionString: ownerUrl });
      await owner2.connect();
      await owner2.query(`REVOKE UPDATE ON events FROM ${nm.appRole}`);
      await owner2.end();
      await expect(verifyAppendOnly(appUrl, false)).resolves.toContain('cannot UPDATE');
    });

    it('does not swallow an unexpected error of the probe', async () => {
      const c = new pg.Client({ connectionString: ADMIN_URL });
      await c.connect();
      await c.query(`ALTER ROLE ${nm.appRole} SET default_transaction_read_only = on`);
      await c.end();
      try {
        // The probe's UPDATE now fails with 25006 (read-only transaction), not 42501.
        await expect(verifyAppendOnly(appUrl, false)).rejects.toMatchObject({ code: '25006' });
      } finally {
        const r = new pg.Client({ connectionString: ADMIN_URL });
        await r.connect();
        await r.query(`ALTER ROLE ${nm.appRole} RESET default_transaction_read_only`);
        await r.end();
      }
    });

    it('refuses dangerous role names with a fail precheck and a 400 from plan and apply', async () => {
      const { post } = await controller();
      const admin = decodeURIComponent(new URL(ADMIN_URL!).username);
      const c = new pg.Client({ connectionString: ADMIN_URL });
      await c.connect();
      await c.query(`CREATE ROLE kilo_big_${sfx} LOGIN CREATEROLE`);
      await c.end();

      for (const bad of [admin, `kilo_big_${sfx}`]) {
        const body = { mode: 'recommended', adminUrl: ADMIN_URL, ...nm, appRole: bad };
        const pre = (await post('/setup/precheck', body)).json();
        expect(pre.ok).toBe(false);
        expect(pre.items.find((i: { id: string }) => i.id === 'appRoleExists')).toMatchObject({
          level: 'fail',
          messageKey: 'setup.check.appRoleExists.fail',
        });
        const plan = await post('/setup/plan', body);
        expect(plan.statusCode).toBe(400);
        const apply = await post('/setup/apply', {
          plan: {
            ...body,
            storeId: 'store-1',
            port: 3000,
            ownerPassword: generateSecret(),
            appPassword: generateSecret(),
            singleAccount: false,
            items: [],
          },
          adminUrl: ADMIN_URL,
        });
        expect(apply.statusCode).toBe(400);
      }
      // The owner role is checked too.
      const own = await post('/setup/plan', {
        mode: 'recommended',
        adminUrl: ADMIN_URL,
        ...nm,
        ownerRole: admin,
      });
      expect(own.statusCode).toBe(400);
    });

    it('accepts an existing ordinary role and says its password will be replaced', async () => {
      const { post } = await controller();
      const pre = (await post('/setup/precheck', { adminUrl: ADMIN_URL, ...nm })).json();
      expect(pre.ok).toBe(true);
      expect(pre.items.find((i: { id: string }) => i.id === 'appRoleExists')).toMatchObject({
        level: 'warn',
        messageKey: 'setup.check.appRoleExists.warn',
      });
      const plan = await post('/setup/plan', { mode: 'recommended', adminUrl: ADMIN_URL, ...nm });
      expect(plan.statusCode).toBe(200);
    });
  });
});
