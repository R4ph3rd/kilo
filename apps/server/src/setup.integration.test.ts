import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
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

  it('refuses to delete a database that is not a Kilo database (K-POS-036)', async () => {
    const sfx = randomBytes(4).toString('hex');
    const n = { database: `other_${sfx}`, ownerRole: `kilo_no_${sfx}`, appRole: `kilo_na_${sfx}` };
    const dir = await mkdtemp(join(tmpdir(), 'kilo-install-'));
    const configPath = join(dir, 'kilo-server.json');
    const repository = switchableRepository(new MemoryServerEventRepository());
    const setup = new SetupController({
      configPath,
      configured: false,
      repository,
      version: 't',
      port: 3000,
      token: 'tok',
    });
    const app = buildApp({ repository, setup });
    const del = () =>
      app.inject({
        method: 'POST',
        url: '/setup/delete-existing',
        headers: { authorization: 'Bearer tok' },
        payload: { adminUrl: ADMIN_URL, ...n, confirm: 'SUPPRIMER' },
      });
    const url = new URL(ADMIN_URL!);
    url.pathname = `/${n.database}`;
    const admin = new pg.Client({ connectionString: ADMIN_URL });
    await admin.connect();
    const other = new pg.Client({ connectionString: url.toString() });
    other.on('error', () => undefined);
    try {
      await admin.query(`CREATE DATABASE ${n.database}`);
      await admin.query(`CREATE ROLE ${n.ownerRole}`);
      await other.connect();
      // Another application with tables of the same names is still not Kilo.
      await other.query('CREATE TABLE events (id int)');
      await other.query('CREATE TABLE schema_migrations (version text)');
      await writeFile(configPath, '{}');

      const res = await del();
      expect(res.statusCode, res.body).toBe(400);
      expect(res.json().reason).toBe('this is not a Kilo database, nothing was deleted');
      expect((await other.query('SELECT count(*) FROM events')).rowCount).toBe(1);
      expect(
        (await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [n.ownerRole])).rowCount,
      ).toBe(1);
      await stat(configPath);
    } finally {
      await other.end().catch(() => undefined);
      await admin.query(`DROP DATABASE IF EXISTS ${n.database} WITH (FORCE)`);
      await admin.query(`DROP ROLE IF EXISTS ${n.ownerRole}`);
      await admin.end();
    }
  });

  it('refuses a migrated database that lacks the Kilo event migration (K-PLT-129)', async () => {
    const sfx = randomBytes(4).toString('hex');
    const n = { database: `other_${sfx}`, ownerRole: `kilo_mo_${sfx}`, appRole: `kilo_ma_${sfx}` };
    const dir = await mkdtemp(join(tmpdir(), 'kilo-install-'));
    const repository = switchableRepository(new MemoryServerEventRepository());
    const setup = new SetupController({
      configPath: join(dir, 'k.json'), // no file: the name cannot match a configured one
      configured: false,
      repository,
      version: 't',
      port: 3000,
      token: 'tok',
    });
    const app = buildApp({ repository, setup });
    const url = new URL(ADMIN_URL!);
    url.pathname = `/${n.database}`;
    const admin = new pg.Client({ connectionString: ADMIN_URL });
    await admin.connect();
    const other = new pg.Client({ connectionString: url.toString() });
    other.on('error', () => undefined);
    try {
      await admin.query(`CREATE DATABASE ${n.database}`);
      await other.connect();
      // The marker query succeeds here (both tables, a `name` column) and finds no row.
      await other.query('CREATE TABLE events (id int)');
      await other.query('CREATE TABLE schema_migrations (name text)');
      await other.query("INSERT INTO schema_migrations (name) VALUES ('0001_init.sql')");

      const res = await app.inject({
        method: 'POST',
        url: '/setup/delete-existing',
        headers: { authorization: 'Bearer tok' },
        payload: { adminUrl: ADMIN_URL, ...n, confirm: 'SUPPRIMER' },
      });
      expect(res.statusCode, res.body).toBe(400);
      expect(res.json().reason).toBe('this is not a Kilo database, nothing was deleted');
      expect((await other.query('SELECT name FROM schema_migrations')).rowCount).toBe(1);
    } finally {
      await other.end().catch(() => undefined);
      await admin.query(`DROP DATABASE IF EXISTS ${n.database} WITH (FORCE)`);
      await admin.end();
    }
  });

  it('deletes a real Kilo database under a custom name, known by its schema (K-PLT-129)', async () => {
    const sfx = randomBytes(4).toString('hex');
    // Neither the recommended name nor anything that looks like it.
    const n = { database: `shop_${sfx}`, ownerRole: `kilo_co_${sfx}`, appRole: `kilo_ca_${sfx}` };
    const dir = await mkdtemp(join(tmpdir(), 'kilo-install-'));
    const mk = (configPath: string) => {
      const repository = switchableRepository(new MemoryServerEventRepository());
      const setup = new SetupController({
        configPath,
        configured: false,
        repository,
        version: 't',
        port: 3000,
        token: 'tok',
      });
      const app = buildApp({ repository, setup });
      return (url: string, payload: object) =>
        app.inject({ method: 'POST', url, headers: { authorization: 'Bearer tok' }, payload });
    };
    const admin = new pg.Client({ connectionString: ADMIN_URL });
    await admin.connect();
    const count = async (sql: string, v: unknown[]) => (await admin.query(sql, v)).rowCount;
    try {
      const install = mk(join(dir, 'installed.json'));
      const plan = (
        await install('/setup/plan', { mode: 'recommended', adminUrl: ADMIN_URL, ...n })
      ).json();
      const applied = await install('/setup/apply', { plan, adminUrl: ADMIN_URL });
      expect(applied.statusCode, applied.body).toBe(200);

      // This controller has no config file, so only the Kilo marker can allow the drop.
      const res = await mk(join(dir, 'absent.json'))('/setup/delete-existing', {
        adminUrl: ADMIN_URL,
        ...n,
        confirm: 'SUPPRIMER',
      });
      expect(res.statusCode, res.body).toBe(200);
      expect(res.json().database).toEqual({ name: n.database, deleted: true });
      expect(await count('SELECT 1 FROM pg_database WHERE datname = $1', [n.database])).toBe(0);
      expect(
        await count('SELECT 1 FROM pg_roles WHERE rolname = ANY($1)', [[n.ownerRole, n.appRole]]),
      ).toBe(0);
    } finally {
      await admin.query(`DROP DATABASE IF EXISTS ${n.database} WITH (FORCE)`);
      for (const role of [n.appRole, n.ownerRole]) {
        if ((await count('SELECT 1 FROM pg_roles WHERE rolname = $1', [role])) === 0) continue;
        await admin.query(`DROP OWNED BY ${role}`);
        await admin.query(`DROP ROLE ${role}`);
      }
      await admin.end();
    }
  });

  it('deletes existing data for real (K-PLT-126), is idempotent, then a fresh install works', async () => {
    const sfx = randomBytes(4).toString('hex');
    const n = {
      database: `kilo_a_${sfx}`,
      ownerRole: `kilo_ao_${sfx}`,
      appRole: `kilo_aa_${sfx}`,
    };
    const dir = await mkdtemp(join(tmpdir(), 'kilo-install-'));
    const configPath = join(dir, 'kilo-server.json');
    const mk = () => {
      const repository = switchableRepository(new MemoryServerEventRepository());
      const setup = new SetupController({
        configPath,
        configured: false,
        repository,
        version: 't',
        port: 3000,
        token: 'tok',
      });
      return { setup, app: buildApp({ repository, setup }) };
    };
    const post = (a: ReturnType<typeof mk>['app'], url: string, payload: object) =>
      a.inject({ method: 'POST', url, headers: { authorization: 'Bearer tok' }, payload });
    const first = mk();
    const plan1 = (
      await post(first.app, '/setup/plan', { mode: 'recommended', adminUrl: ADMIN_URL, ...n })
    ).json();
    const ap1 = await post(first.app, '/setup/apply', { plan: plan1, adminUrl: ADMIN_URL });
    expect(ap1.statusCode, ap1.body).toBe(200);
    // Keep a connection open on the old database: it must be terminated, not block the drop.
    const ownerUrl = new URL(ADMIN_URL!);
    ownerUrl.username = n.ownerRole;
    ownerUrl.password = plan1.ownerPassword;
    ownerUrl.pathname = `/${n.database}`;
    const open = new pg.Client({ connectionString: ownerUrl.toString() });
    open.on('error', () => undefined);
    await open.connect();
    await writeFile(configPath, '{}');

    const admin = new pg.Client({ connectionString: ADMIN_URL });
    await admin.connect();
    const has = async (sql: string, v: string) => (await admin.query(sql, [v])).rowCount! > 0;
    const exists = async () => ({
      db: await has('SELECT 1 FROM pg_database WHERE datname = $1', n.database),
      owner: await has('SELECT 1 FROM pg_roles WHERE rolname = $1', n.ownerRole),
      app: await has('SELECT 1 FROM pg_roles WHERE rolname = $1', n.appRole),
    });
    expect(await exists()).toEqual({ db: true, owner: true, app: true });

    // Fresh controller (setup mode): refused without the token and without the typed word.
    const second = mk();
    const body = { adminUrl: ADMIN_URL, ...n };
    expect(
      (
        await second.app.inject({
          method: 'POST',
          url: '/setup/delete-existing',
          payload: { ...body, confirm: 'SUPPRIMER' },
        })
      ).statusCode,
    ).toBe(401);
    const noWord = await post(second.app, '/setup/delete-existing', body);
    expect(noWord.statusCode).toBe(400);
    expect(await exists()).toEqual({ db: true, owner: true, app: true });
    await stat(configPath);

    const res = await post(second.app, '/setup/delete-existing', { ...body, confirm: 'SUPPRIMER' });
    expect(res.statusCode, res.body).toBe(200);
    const out = res.json();
    expect(out.database).toEqual({ name: n.database, deleted: true });
    expect(out.roles.map((r: { name: string }) => r.name).sort()).toEqual(
      [n.appRole, n.ownerRole].sort(),
    );
    expect(out.roles.every((r: { deleted: boolean }) => r.deleted)).toBe(true);
    expect(out.config).toEqual({ path: configPath, deleted: true });
    await expect(stat(configPath)).rejects.toThrow();
    expect(await exists()).toEqual({ db: false, owner: false, app: false });
    await open.end().catch(() => undefined);

    // Idempotent: a second call reports everything absent.
    const again = await post(second.app, '/setup/delete-existing', {
      ...body,
      confirm: 'SUPPRIMER',
    });
    expect(again.statusCode, again.body).toBe(200);
    const out2 = again.json();
    expect(out2.database.deleted).toBe(false);
    expect(out2.roles.every((r: { deleted: boolean }) => !r.deleted)).toBe(true);
    expect(out2.roles).toHaveLength(2);
    expect(out2.config.deleted).toBe(false);

    // Refused outside setup mode, nothing touched.
    const configured = mk();
    configured.setup.markConfigured();
    const late = await post(configured.app, '/setup/delete-existing', {
      ...body,
      confirm: 'SUPPRIMER',
    });
    expect(late.statusCode).toBe(403);

    // Fresh install under the usual names works.
    const plan2 = (
      await post(second.app, '/setup/plan', { mode: 'recommended', adminUrl: ADMIN_URL, ...n })
    ).json();
    const ap2 = await post(second.app, '/setup/apply', { plan: plan2, adminUrl: ADMIN_URL });
    expect(ap2.statusCode, ap2.body).toBe(200);
    expect(await exists()).toEqual({ db: true, owner: true, app: true });
    await admin.end();
    // Cleanup of this test's throwaway objects.
    const c = new pg.Client({ connectionString: ADMIN_URL });
    await c.connect();
    await c.query(`DROP DATABASE IF EXISTS ${n.database} WITH (FORCE)`);
    for (const r of [n.appRole, n.ownerRole]) {
      if ((await c.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [r])).rowCount === 0)
        continue;
      await c.query(`DROP OWNED BY ${r}`);
      await c.query(`DROP ROLE ${r}`);
    }
    await c.end();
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
