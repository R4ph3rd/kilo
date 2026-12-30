import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { parseConfig, readConfig, writeConfig } from './config';
import { MemoryServerEventRepository } from './repository';
import {
  SetupController,
  buildPlan,
  generateSecret,
  parsePgUrl,
  roleRefusal,
  validatePlan,
} from './setup';
import { switchableRepository } from './switchable-repository';

async function make(opts: { configured?: boolean } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'kilo-setup-'));
  const repository = switchableRepository(new MemoryServerEventRepository());
  const setup = new SetupController({
    configPath: join(dir, 'kilo-server.json'),
    configured: opts.configured ?? false,
    repository,
    version: '9.9.9',
    port: 3000,
    token: 'tok-' + generateSecret(),
  });
  const app = buildApp({ repository, setup });
  return { app, setup, dir, repository };
}
const post = (
  app: ReturnType<typeof buildApp>,
  url: string,
  token: string | undefined,
  payload: unknown,
) =>
  app.inject({
    method: 'POST',
    url,
    payload: payload as object,
    ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
  });

describe('setup token handling', () => {
  it('status needs no token', async () => {
    const { app } = await make();
    const r = await app.inject({ url: '/setup/status' });
    expect(r.json()).toEqual({ configured: false, version: '9.9.9', setupTokenRequired: true });
  });

  it('refuses without token (401) and with a wrong token (401)', async () => {
    const { app } = await make();
    expect((await post(app, '/setup/plan', undefined, {})).statusCode).toBe(401);
    expect((await post(app, '/setup/plan', 'nope', {})).statusCode).toBe(401);
  });

  it('accepts Bearer and X-Kilo-Setup-Token', async () => {
    const { app, setup } = await make();
    const body = { mode: 'custom', appUrl: 'postgres://a:b@localhost/kilo' };
    expect((await post(app, '/setup/plan', setup.token, body)).statusCode).toBe(200);
    const r = await app.inject({
      method: 'POST',
      url: '/setup/plan',
      headers: { 'x-kilo-setup-token': setup.token! },
      payload: body,
    });
    expect(r.statusCode).toBe(200);
  });

  it('locks out after repeated wrong tokens (429)', async () => {
    const { app } = await make();
    for (let i = 0; i < 5; i++) await post(app, '/setup/plan', 'bad', {});
    const r = await post(app, '/setup/plan', 'bad', {});
    expect(r.statusCode).toBe(429);
    expect(r.headers['retry-after']).toBeDefined();
  });

  it('is refused (403) once configured, token or not', async () => {
    const { app, setup } = await make({ configured: true });
    expect(setup.token).toBeUndefined();
    expect((await app.inject({ url: '/setup/status' })).json()).toMatchObject({
      configured: true,
      setupTokenRequired: false,
    });
    for (const p of ['precheck', 'plan', 'apply']) {
      expect((await post(app, `/setup/${p}`, 'x', {})).statusCode).toBe(403);
    }
  });

  it('generates 192-bit URL-safe secrets', () => {
    expect(generateSecret()).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(generateSecret()).not.toBe(generateSecret());
  });
});

describe('plan', () => {
  it('recommended plan is pre-filled with generated passwords', async () => {
    // buildPlan is pure; the HTTP route also inspects roles (see "role inspection fails closed").
    const r = buildPlan(
      { mode: 'recommended', adminUrl: 'postgres://postgres:x@localhost:5432/postgres' },
      3000,
    );
    if (!('plan' in r)) throw new Error('plan expected');
    const p = r.plan;
    expect(p).toMatchObject({
      database: 'kilo',
      ownerRole: 'kilo_owner',
      appRole: 'kilo_app',
      port: 3000,
      singleAccount: false,
    });
    expect(p.ownerPassword).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(p.appPassword).not.toBe(p.ownerPassword);
  });

  it('custom single account warns', () => {
    const r = buildPlan({ mode: 'custom', appUrl: 'postgres://a:b@h/kilo' }, 3000);
    expect('plan' in r && r.plan.singleAccount).toBe(true);
    expect('plan' in r && r.plan.items[0]!.level).toBe('warn');
  });

  it('rejects bad identifiers, urls and equal roles', () => {
    const admin = 'postgres://u:p@h/postgres';
    expect(
      'error' in buildPlan({ mode: 'recommended', adminUrl: admin, database: 'a;drop' }, 3000),
    ).toBe(true);
    expect(
      'error' in
        buildPlan({ mode: 'recommended', adminUrl: admin, ownerRole: 'x', appRole: 'x' }, 3000),
    ).toBe(true);
    expect('error' in buildPlan({ mode: 'recommended', adminUrl: 'http://h' }, 3000)).toBe(true);
    expect('error' in buildPlan({ mode: 'custom', appUrl: 'nope' }, 3000)).toBe(true);
    expect('error' in buildPlan({ mode: 'x' }, 3000)).toBe(true);
    expect(parsePgUrl('postgres://h/db')).toBeDefined();
  });

  it('apply validates the plan (weak passwords refused)', () => {
    const r = buildPlan({ mode: 'recommended', adminUrl: 'postgres://u:p@h/x' }, 3000);
    const plan = { ...('plan' in r ? r.plan : {}), appPassword: 'short' };
    expect(typeof validatePlan(plan)).toBe('string');
  });
});

describe('precheck', () => {
  it('reports a connection failure, never throws, and leaks no password', async () => {
    const { app, setup } = await make();
    const r = await post(app, '/setup/precheck', setup.token, {
      adminUrl: 'postgres://admin:SECRETPW@127.0.0.1:1/postgres',
    });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body.ok).toBe(false);
    expect(body.items.find((i: { id: string }) => i.id === 'connection')).toMatchObject({
      level: 'fail',
      messageKey: 'setup.check.connection.fail',
    });
    expect(JSON.stringify(body)).not.toContain('SECRETPW');
  });

  it('400 on invalid body', async () => {
    const { app, setup } = await make();
    expect((await post(app, '/setup/precheck', setup.token, { adminUrl: 'x' })).statusCode).toBe(
      400,
    );
  });
});

describe('role inspection fails closed', () => {
  it('plan and apply refuse with a 400 naming the error when the inspection fails', async () => {
    const { app, setup } = await make();
    const body = {
      mode: 'recommended',
      adminUrl: 'postgres://admin:SECRETPW@127.0.0.1:1/postgres',
      database: 'kilo',
      ownerRole: 'kilo_owner',
      appRole: 'kilo_app',
    };
    const plan = await post(app, '/setup/plan', setup.token, body);
    expect(plan.statusCode).toBe(400);
    expect(plan.json().reason).toContain('role inspection failed');
    const applied = await post(app, '/setup/apply', setup.token, {
      adminUrl: body.adminUrl,
      plan: {
        mode: 'recommended',
        database: 'kilo',
        ownerRole: 'kilo_owner',
        appRole: 'kilo_app',
        ownerPassword: 'a'.repeat(32),
        appPassword: 'b'.repeat(32),
      },
    });
    expect(applied.statusCode).toBe(400);
    expect(applied.json().reason).toContain('role inspection failed');
  });
});

describe('config file and switchable repository', () => {
  it('writes mode 0600 and round-trips; rejects bad content', async () => {
    const { dir } = await make();
    const p = join(dir, 'c.json');
    await writeConfig(p, { version: 1, databaseUrl: 'postgres://a:b@h/d', adminToken: 't' });
    expect((await stat(p)).mode & 0o777).toBe(0o600);
    expect(await readConfig(p)).toEqual({
      version: 1,
      databaseUrl: 'postgres://a:b@h/d',
      adminToken: 't',
    });
    expect(await readConfig(join(dir, 'missing.json'))).toBeUndefined();
    expect(() => parseConfig({ version: 2 })).toThrow();
    expect(() => parseConfig({ version: 1 })).toThrow();
    expect(await readFile(p, 'utf8')).not.toContain('password":');
  });

  it('tracks writes so the live switch is refused when data exists', async () => {
    const { repository } = await make();
    expect(repository.dirty).toBe(false);
    await repository.savePairingCode({ codeHash: 'h', storeId: 'S', deviceId: 'D', expiresAt: 1 });
    expect(repository.dirty).toBe(true);
    repository.switchTo(new MemoryServerEventRepository());
    expect(repository.dirty).toBe(false);
  });
});

describe('role safety (recommended mode)', () => {
  const ordinary = { exists: true, superuser: false, createRole: false, ownsOtherDatabases: false };
  const absent = { ...ordinary, exists: false };
  it('refuses the administrator own role, even when it is not in the catalog flags', () => {
    expect(roleRefusal('postgres', 'postgres', absent)).toBe('administrator');
  });
  it('refuses superusers, CREATEROLE roles and owners of other databases', () => {
    expect(roleRefusal('r', 'a', { ...ordinary, superuser: true })).toBe('superuser');
    expect(roleRefusal('r', 'a', { ...ordinary, createRole: true })).toBe('createrole');
    expect(roleRefusal('r', 'a', { ...ordinary, ownsOtherDatabases: true })).toBe('ownsDatabases');
  });
  it('accepts a new role and an existing ordinary role', () => {
    expect(roleRefusal('kilo_app', 'a', absent)).toBeUndefined();
    expect(roleRefusal('kilo_app', 'a', ordinary)).toBeUndefined();
  });
});

describe('POST /setup/delete-existing guards (K-PLT-126)', () => {
  const url = '/setup/delete-existing';
  it('is 401 without the token, 400 without the typed confirmation, 403 once configured', async () => {
    const { app, setup } = await make();
    const h = { authorization: `Bearer ${setup.token}` };
    const post = (payload: object, headers: Record<string, string> = h) =>
      app.inject({ method: 'POST', url, headers, payload });
    expect((await app.inject({ method: 'POST', url, payload: {} })).statusCode).toBe(401);
    const body = { adminUrl: 'postgres://a:b@h/postgres' };
    for (const confirm of [undefined, '', 'supprimer', 'OUI', true]) {
      const r = await post({ ...body, confirm });
      expect(r.statusCode).toBe(400);
      expect(r.json().reason).toBe('confirmation required');
    }
    expect((await post({ adminUrl: 'nope', confirm: 'SUPPRIMER' })).statusCode).toBe(400);
    expect((await post({ ...body, confirm: 'SUPPRIMER', database: 'a; DROP' })).statusCode).toBe(
      400,
    );
    expect((await post({ ...body, confirm: 'SUPPRIMER', database: 'postgres' })).statusCode).toBe(
      400,
    );
    expect(
      (await post({ ...body, confirm: 'SUPPRIMER', ownerRole: 'same', appRole: 'same' }))
        .statusCode,
    ).toBe(400);
    setup.markConfigured();
    expect((await post({ ...body, confirm: 'SUPPRIMER' })).statusCode).toBe(403);
  });
  it('no longer serves the archive route', async () => {
    const { app, setup } = await make();
    const r = await app.inject({
      method: 'POST',
      url: '/setup/archive-existing',
      headers: { authorization: `Bearer ${setup.token}` },
      payload: {},
    });
    expect(r.statusCode).toBe(404);
  });
});

describe('readConfig with invalid JSON (K-PLT-159)', () => {
  it('never quotes the file, which holds secrets', async () => {
    const p = join(await mkdtemp(join(tmpdir(), 'kilo-badcfg-')), 'kilo-server.json');
    await writeFile(p, '{"adminToken": zQ7xW9kJ2vB5}');
    const err = await readConfig(p).then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(err?.message).toContain(p);
    expect(err?.message).not.toContain('zQ7x');
    expect(err?.cause).toBeUndefined();
  });
});
