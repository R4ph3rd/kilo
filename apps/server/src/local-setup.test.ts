import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditEvents, storeSetup, type AutoSetupRequest } from '@kilo/core';
import { expect, it, vi } from 'vitest';
import {
  InProcessTransport,
  MemoryEventStore,
  SyncEngine,
  createKilo,
  listUsers,
  verifyPin,
} from '../../../packages/db/src/index';
import { buildApp } from './app';
import { LocalSetup, LOCAL_PAIR_SECRET_FILE, SETUP_SECRET_FILE } from './local-setup';
import { describeRepos, newRepo } from './test-support';

const request: AutoSetupRequest = {
  storeName: 'Chez Odile',
  addressLines: ['12 rue des Halles', '35000 Rennes'],
  managerName: 'Odile',
  managerPin: '482913',
  dataset: 'trial-primeur',
};

async function embedded(logger?: { write: (line: string) => void }) {
  const dataDir = await mkdtemp(join(tmpdir(), 'kilo-local-'));
  const repository = await newRepo();
  const localSetup = new LocalSetup({ dataDir, repository, storeId: 'store-1' });
  const app = buildApp({
    repository,
    localSetup,
    ...(logger ? { logger: { level: 'trace', stream: logger } } : {}),
  });
  await localSetup.publish();
  const read = async (f: string) => (await readFile(join(dataDir, f), 'utf8')).trim();
  const secret = await read(SETUP_SECRET_FILE);
  const pairSecret = await read(LOCAL_PAIR_SECRET_FILE);
  const post = (
    url: string,
    bearer: string | undefined,
    payload?: unknown,
    extra: { remoteAddress?: string; headers?: Record<string, string> } = {},
  ) =>
    app.inject({
      method: 'POST',
      url,
      ...(extra.remoteAddress ? { remoteAddress: extra.remoteAddress } : {}),
      headers: {
        ...(bearer === undefined ? {} : { authorization: `Bearer ${bearer}` }),
        ...extra.headers,
      },
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
  return { app, dataDir, repository, localSetup, secret, pairSecret, post, read };
}

describeRepos('local automatic setup', () => {
  it('writes two distinct owner-only secret files', async () => {
    const t = await embedded();
    expect(t.secret).not.toBe(t.pairSecret);
    for (const f of [SETUP_SECRET_FILE, LOCAL_PAIR_SECRET_FILE]) {
      expect((await stat(join(t.dataDir, f))).mode & 0o777).toBe(0o600);
    }
  });

  it('creates the store and manager, pairs the till, and the till reads them by sync', async () => {
    const lines: string[] = [];
    const t = await embedded({ write: (l) => lines.push(l) });
    const res = await t.post('/setup/auto', t.secret, request);
    expect(res.statusCode, res.body).toBe(200);
    const out = res.json();
    expect(out).toMatchObject({
      storeId: 'store-1',
      dataset: 'trial-primeur',
      trialKind: 'greengrocer',
      pairing: { storeId: 'store-1', role: 'manager' },
    });
    await expect(stat(join(t.dataDir, SETUP_SECRET_FILE))).rejects.toThrow();

    const store = new MemoryEventStore({ storeId: 'store-1', deviceId: out.pairing.deviceId });
    const engine = new SyncEngine({
      store,
      transport: new InProcessTransport(t.app, out.pairing.token),
      storeId: 'store-1',
      deviceId: out.pairing.deviceId,
      intervalMs: 1000,
    });
    const status = await engine.syncNow();
    expect(status.state).toBe('synced');
    expect(status.rejected ?? 0).toBe(0);
    const users = await listUsers(store);
    expect(users).toMatchObject([{ id: out.managerUserId, name: 'Odile', role: 'manager' }]);
    expect(await verifyPin('482913', users[0]!.credential!)).toBe(true);
    expect(await verifyPin('000000', users[0]!.credential!)).toBe(false);
    const kilo = createKilo({ store, clock: () => new Date().toISOString(), actor: 'u' });
    const settings = await kilo.queries.settings();
    expect(settings['store.name']).toBe('Chez Odile');
    expect(settings['store.address']).toBe('12 rue des Halles\n35000 Rennes');
    expect(storeSetup(settings)).toEqual({ complete: true, missing: ['siret', 'vatNumber'] });
    const events = await t.repository.byDevice('store-1');
    expect(await auditEvents([...events.values()].flat())).toMatchObject({ ok: true });

    const logs = lines.join('');
    expect(logs).not.toBe('');
    for (const s of [t.secret, t.pairSecret, request.managerPin, out.pairing.token]) {
      expect(logs).not.toContain(s);
    }
  });

  it('answers 403 once set up, with any secret, and writes nothing more', async () => {
    const t = await embedded();
    expect((await t.post('/setup/auto', t.secret, request)).statusCode).toBe(200);
    const head = await t.repository.head('store-1');
    for (const bearer of [t.secret, 'wrong', undefined]) {
      const again = await t.post('/setup/auto', bearer, request);
      expect(again.statusCode).toBe(403);
      expect(again.json().messageKey).toBe('setup.auto.error.alreadySetUp');
    }
    expect(await t.repository.head('store-1')).toBe(head);

    // After a restart: no setup secret is written, the store stays set up, local pairing works.
    const restarted = new LocalSetup({
      dataDir: t.dataDir,
      repository: t.repository,
      storeId: 'store-1',
    });
    await restarted.publish();
    await expect(stat(join(t.dataDir, SETUP_SECRET_FILE))).rejects.toThrow();
    expect(await t.read(LOCAL_PAIR_SECRET_FILE)).not.toBe(t.pairSecret);
  });

  it('creates one store only for two concurrent calls', async () => {
    const t = await embedded();
    const codes = (
      await Promise.all([
        t.post('/setup/auto', t.secret, request),
        t.post('/setup/auto', t.secret, request),
      ])
    ).map((r) => r.statusCode);
    expect(codes.filter((c) => c === 200)).toHaveLength(1);
    const events = await t.repository.deviceEvents('store-1', 'kilo-server');
    expect(events.filter((e) => e.type === 'user.created')).toHaveLength(1);
  });

  it('refuses every other computer and anything forwarded, without counting tries', async () => {
    const t = await embedded();
    const refused: { remoteAddress?: string; headers?: Record<string, string> }[] = [
      { remoteAddress: '192.168.1.20' },
      { remoteAddress: '10.0.0.1' },
      { remoteAddress: '::ffff:192.168.1.20' },
      { remoteAddress: 'fe80::1' },
      { headers: { 'x-forwarded-for': '127.0.0.1' } },
      { headers: { forwarded: 'for=127.0.0.1' } },
      { headers: { 'x-real-ip': '127.0.0.1' } },
    ];
    for (const extra of refused) {
      for (const [url, bearer] of [
        ['/setup/auto', t.secret],
        ['/setup/local-pair', t.pairSecret],
      ] as const) {
        const res = await t.post(url, bearer, request, extra);
        expect(res.statusCode, `${url} ${JSON.stringify(extra)}`).toBe(403);
      }
    }
    for (const remoteAddress of ['::1', '::ffff:127.0.0.1']) {
      const res = await t.post('/setup/local-pair', t.pairSecret, undefined, { remoteAddress });
      expect(res.statusCode).toBe(409);
    }
    expect((await t.post('/setup/auto', t.secret, request)).statusCode).toBe(200);
  });

  it('answers 401 for a wrong or missing secret and locks out after 5 wrong ones', async () => {
    const now = vi.fn(() => Date.UTC(2026, 11, 29));
    const dataDir = await mkdtemp(join(tmpdir(), 'kilo-local-'));
    const repository = await newRepo();
    const localSetup = new LocalSetup({ dataDir, repository, storeId: 'store-1', now });
    const app = buildApp({ repository, localSetup });
    await localSetup.publish();
    const secret = (await readFile(join(dataDir, SETUP_SECRET_FILE), 'utf8')).trim();
    const post = (bearer?: string) =>
      app.inject({
        method: 'POST',
        url: '/setup/auto',
        headers: bearer ? { authorization: `Bearer ${bearer}` } : {},
        payload: request,
      });
    expect((await post()).statusCode).toBe(401);
    for (let i = 0; i < 5; i++) expect((await post('wrong')).statusCode).toBe(401);
    const locked = await post(secret);
    expect(locked.statusCode).toBe(429);
    expect(locked.headers['retry-after']).toBe('900');
    now.mockReturnValue(Date.UTC(2026, 11, 29, 0, 16));
    expect((await post(secret)).statusCode).toBe(200);
  });

  it('keeps the two secrets apart and validates the body', async () => {
    const t = await embedded();
    expect((await t.post('/setup/auto', t.pairSecret, request)).statusCode).toBe(401);
    expect((await t.post('/setup/local-pair', t.secret)).statusCode).toBe(401);
    const bad = await t.post('/setup/auto', t.secret, { ...request, managerPin: '12' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().fields).toEqual([
      { field: 'managerPin', messageKey: 'setup.auto.error.managerPin' },
    ]);
    expect(await t.repository.head('store-1')).toBe(0);
  });

  it('pairs the local till again with the local-pair secret', async () => {
    const t = await embedded();
    const first = (await t.post('/setup/auto', t.secret, request)).json();
    const res = await t.post('/setup/local-pair', t.pairSecret);
    expect(res.statusCode, res.body).toBe(200);
    const again = res.json();
    expect(again).toMatchObject({ storeId: 'store-1', role: 'manager' });
    expect(again.deviceId).not.toBe(first.pairing.deviceId);
    const pull = await t.app.inject({
      url: '/v1/stores/store-1/events',
      headers: { authorization: `Bearer ${again.token}` },
    });
    expect(pull.statusCode).toBe(200);
  });

  it('replaces the local-pair secret after each use, and refuses a replay', async () => {
    const t = await embedded();
    await t.post('/setup/auto', t.secret, request);
    const path = join(t.dataDir, LOCAL_PAIR_SECRET_FILE);
    let secret = t.pairSecret;
    for (let i = 0; i < 2; i++) {
      expect((await t.post('/setup/local-pair', secret)).statusCode).toBe(200);
      expect((await t.post('/setup/local-pair', secret)).statusCode).toBe(401);
      const next = await t.read(LOCAL_PAIR_SECRET_FILE);
      expect(next).not.toBe(secret);
      expect((await stat(path)).mode & 0o777).toBe(0o600);
      secret = next;
    }
    expect((await readdir(t.dataDir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('pairs once only for two concurrent calls with the same secret', async () => {
    const t = await embedded();
    await t.post('/setup/auto', t.secret, request);
    const saveToken = vi.spyOn(t.repository, 'saveToken');
    const codes = (
      await Promise.all([
        t.post('/setup/local-pair', t.pairSecret),
        t.post('/setup/local-pair', t.pairSecret),
      ])
    ).map((r) => r.statusCode);
    expect(codes.sort()).toEqual([200, 401]);
    expect(saveToken).toHaveBeenCalledTimes(1);
  });

  it('pairs nothing when the new secret cannot be written, and works once it can', async () => {
    const t = await embedded();
    await t.post('/setup/auto', t.secret, request);
    const path = join(t.dataDir, LOCAL_PAIR_SECRET_FILE);
    // A folder in the way of the rename.
    await rm(path);
    await mkdir(path);
    await writeFile(join(path, 'in-the-way'), '');
    const saveToken = vi.spyOn(t.repository, 'saveToken');
    expect((await t.post('/setup/local-pair', t.pairSecret)).statusCode).toBe(500);
    expect(saveToken).not.toHaveBeenCalled();
    await rm(path, { recursive: true });
    expect((await t.post('/setup/local-pair', t.pairSecret)).statusCode).toBe(200);
  });

  it('counts a store that already holds till events as set up', async () => {
    const t = await embedded();
    const till = new MemoryEventStore({ storeId: 'store-1', deviceId: 'A' });
    await till.append({
      type: 'settings.changed',
      actor: 'u',
      payload: { key: 'store.name', value: 'x' },
    });
    await t.repository.addAll('store-1', (await till.since(0)).events);
    expect((await t.post('/setup/auto', t.secret, request)).statusCode).toBe(403);
  });
});

it('does not expose the routes outside embedded mode', async () => {
  const app = buildApp();
  for (const url of ['/setup/auto', '/setup/local-pair']) {
    expect((await app.inject({ method: 'POST', url })).statusCode).toBe(404);
  }
});
