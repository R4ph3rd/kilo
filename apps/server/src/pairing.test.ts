import { expect, it } from 'vitest';
import type { EventDraft } from '@kilo/core';
import {
  HttpTransport,
  MemoryEventStore,
  SyncEngine,
  pairDevice,
  type SyncFetch,
} from '../../../packages/db/src/index';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { PAIRING_ALPHABET } from './pairing';
import { parsePairArgs, runPair } from './pair';
import { sha256Hex } from './pairing';
import { describeRepos, newRepo } from './test-support';

const ADMIN = 'admin-secret';
const adminHeaders = { authorization: `Bearer ${ADMIN}` };

async function setup(opts: { now?: () => number } = {}) {
  const repository = await newRepo();
  let clock = 1_000_000;
  const app = buildApp({
    repository,
    tokens: new DeviceTokens({}),
    adminToken: ADMIN,
    now: opts.now ?? (() => clock),
  });
  return { app, repository, advance: (ms: number) => (clock += ms) };
}
type Ctx = Awaited<ReturnType<typeof setup>>;

const issue = async (c: Ctx, body: object = { storeId: 'store-1' }) => {
  const res = await c.app.inject({
    method: 'POST',
    url: '/admin/pairing-codes',
    headers: adminHeaders,
    payload: body,
  });
  return { res, json: res.json() as { code: string; expiresAt: string } };
};
const pair = (c: Ctx, code: unknown, remoteAddress = '10.0.0.1') =>
  c.app.inject({ method: 'POST', url: '/pair', payload: { code }, remoteAddress });

/** fetch backed by `app.inject`, as the desktop client would call the server. */
const inProcessFetch =
  (app: Ctx['app']): SyncFetch =>
  async (url, init) => {
    const res = await app.inject({
      method: init.method as 'GET' | 'POST',
      url: new URL(url).pathname + new URL(url).search,
      headers: init.headers,
      ...(init.body === undefined ? {} : { payload: init.body }),
    });
    return { status: res.statusCode, json: async () => res.json() };
  };

describeRepos('admin pairing codes', () => {
  it('issues an 8 character code from the unambiguous alphabet, expiring in 15 minutes', async () => {
    const c = await setup();
    const { res, json } = await issue(c);
    expect(res.statusCode).toBe(200);
    expect(json.code).toHaveLength(8);
    expect([...json.code].every((ch) => PAIRING_ALPHABET.includes(ch))).toBe(true);
    expect(PAIRING_ALPHABET).not.toMatch(/[01OIL]/);
    expect(Date.parse(json.expiresAt)).toBe(1_000_000 + 15 * 60_000);
  });

  it('requires the admin token, and is disabled without one', async () => {
    const c = await setup();
    const noAuth = await c.app.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      payload: { storeId: 's' },
    });
    expect(noAuth.statusCode).toBe(401);
    const wrong = await c.app.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      headers: { authorization: 'Bearer nope' },
      payload: { storeId: 's' },
    });
    expect(wrong.statusCode).toBe(401);
    const off = buildApp({ tokens: new DeviceTokens({}), repository: await newRepo() });
    const disabled = await off.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      headers: adminHeaders,
      payload: { storeId: 's' },
    });
    expect(disabled.statusCode).toBe(503);
  });

  it('validates the body', async () => {
    const c = await setup();
    for (const body of [
      {},
      { storeId: '' },
      { storeId: 5 },
      { storeId: 's', deviceId: 7 },
      { storeId: 's', label: 'x'.repeat(101) },
    ]) {
      expect((await issue(c, body)).res.statusCode).toBe(400);
    }
  });

  it('does not store the code or the token in clear', async () => {
    const c = await setup();
    const { json } = await issue(c);
    const body = (await pair(c, json.code)).json() as { token: string };
    expect(await c.repository.findToken(sha256Hex(body.token))).toBeDefined();
    expect(await c.repository.findToken(body.token)).toBeUndefined();
    // The code is burned: its hash no longer resolves.
    expect(await c.repository.consumePairingCode(sha256Hex(json.code), 1_000_001)).toBeUndefined();
  });
});

describeRepos('POST /pair', () => {
  it('returns store, device and a 32 byte base64url token', async () => {
    const c = await setup();
    const { json } = await issue(c, { storeId: 'store-1', deviceId: 'dev-9', label: 'Caisse 1' });
    const res = await pair(c, json.code);
    expect(res.statusCode).toBe(200);
    const body = res.json() as { storeId: string; deviceId: string; token: string };
    expect(body.storeId).toBe('store-1');
    expect(body.deviceId).toBe('dev-9');
    expect(body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('generates a device id when none is given, and tolerates lowercase and dashes', async () => {
    const c = await setup();
    const { json } = await issue(c);
    const typed = `${json.code.slice(0, 4)}-${json.code.slice(4)}`.toLowerCase();
    const body = (await pair(c, typed)).json() as { deviceId: string };
    expect(body.deviceId.length).toBeGreaterThan(8);
  });

  it('rejects reuse', async () => {
    const c = await setup();
    const { json } = await issue(c);
    expect((await pair(c, json.code)).statusCode).toBe(200);
    expect((await pair(c, json.code)).statusCode).toBe(400);
  });

  it('rejects an expired code', async () => {
    const c = await setup();
    const { json } = await issue(c);
    c.advance(15 * 60_000 + 1);
    const res = await pair(c, json.code);
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'invalid_code' });
  });

  it('rejects malformed codes', async () => {
    const c = await setup();
    for (const code of [undefined, 42, '', 'SHORT', 'ABCD234O']) {
      expect((await pair(c, code)).statusCode).toBe(400);
    }
  });

  it('locks an IP out after 5 failures for 15 minutes, per IP', async () => {
    const c = await setup();
    const { json } = await issue(c);
    for (let i = 0; i < 5; i++) expect((await pair(c, 'AAAAAAAA')).statusCode).toBe(400);
    const locked = await pair(c, json.code);
    expect(locked.statusCode).toBe(429);
    expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
    // Another IP is not affected, and the code was not burned by the locked attempt.
    expect((await pair(c, json.code, '10.0.0.2')).statusCode).toBe(200);
    c.advance(15 * 60_000 + 1);
    expect((await pair(c, 'AAAAAAAA')).statusCode).toBe(400);
  });
});

const draft = (n: number): EventDraft => ({
  type: 'settings.changed',
  actor: 'u',
  payload: { key: 'k', value: n },
});

describeRepos('scoped tokens (F12)', () => {
  async function paired(c: Ctx, storeId: string, deviceId: string) {
    const { json } = await issue(c, { storeId, deviceId });
    return (await pair(c, json.code)).json() as {
      storeId: string;
      deviceId: string;
      token: string;
    };
  }
  const auth = (t: string) => ({ authorization: `Bearer ${t}` });

  it('refuses unknown tokens and a token on another store', async () => {
    const c = await setup();
    const a = await paired(c, 'store-1', 'A');
    const get = (store: string, token: string) =>
      c.app.inject({ method: 'GET', url: `/v1/stores/${store}/events`, headers: auth(token) });
    expect((await get('store-1', 'bogus')).statusCode).toBe(401);
    expect((await get('store-1', a.token)).statusCode).toBe(200);
    expect((await get('store-2', a.token)).statusCode).toBe(403);
  });

  it('pulls only its own store, even when another store has events', async () => {
    const c = await setup();
    const a = await paired(c, 'store-1', 'A');
    const b = await paired(c, 'store-2', 'B');
    const engineFor = (id: typeof a, t = 1) => {
      const store = new MemoryEventStore({
        storeId: id.storeId,
        deviceId: id.deviceId,
        now: () => new Date(t).toISOString(),
      });
      const engine = new SyncEngine({
        store,
        transport: new HttpTransport('http://localhost:1', id.token, inProcessFetch(c.app)),
        storeId: id.storeId,
        deviceId: id.deviceId,
        intervalMs: 1000,
      });
      return { store, engine };
    };
    const ea = engineFor(a);
    const eb = engineFor(b);
    await ea.store.appendMany([draft(1)]);
    await eb.store.appendMany([draft(2)]);
    await ea.engine.syncNow();
    await eb.engine.syncNow();
    expect((await ea.store.all()).map((e) => e.storeId)).toEqual(['store-1']);
    expect((await eb.store.all()).map((e) => e.storeId)).toEqual(['store-2']);
  });

  it('refuses to push as another device or with foreign events', async () => {
    const c = await setup();
    const a = await paired(c, 'store-1', 'A');
    const b = await paired(c, 'store-1', 'B');
    const bStore = new MemoryEventStore({ storeId: 'store-1', deviceId: 'B' });
    await bStore.appendMany([draft(1)]);
    const events = await bStore.all();
    const push = (token: string, deviceId: string) =>
      c.app.inject({
        method: 'POST',
        url: '/v1/stores/store-1/events',
        headers: auth(token),
        payload: { deviceId, events },
      });
    expect((await push(a.token, 'B')).statusCode).toBe(403);
    // Claiming to be A but carrying B's events is refused by event validation.
    expect((await push(a.token, 'A')).statusCode).toBe(400);
    expect((await push(b.token, 'B')).statusCode).toBe(200);
  });

  it('keeps KILO_DEVICE_TOKENS working next to issued tokens', async () => {
    const repository = await newRepo();
    const app = buildApp({
      repository,
      adminToken: ADMIN,
      tokens: new DeviceTokens({ legacy: { storeId: 'S', deviceId: 'L' } }),
    });
    const res = await app.inject({
      method: 'GET',
      url: '/v1/stores/S/events',
      headers: auth('legacy'),
    });
    expect(res.statusCode).toBe(200);
  });
});

describeRepos('pairDevice against buildApp', () => {
  it('returns the identity through an in-process fetch', async () => {
    const c = await setup();
    const { json } = await issue(c, { storeId: 'store-1' });
    const id = await pairDevice('http://localhost:3000', json.code, inProcessFetch(c.app));
    expect(id.storeId).toBe('store-1');
    expect(id.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await expect(
      pairDevice('http://localhost:3000', json.code, inProcessFetch(c.app)),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('pairs two devices, then a SyncEngine with the returned identity pushes and pulls', async () => {
    const c = await setup();
    const fetchFn = inProcessFetch(c.app);
    const ids: Awaited<ReturnType<typeof pairDevice>>[] = [];
    for (const deviceId of ['A', 'B']) {
      const { json } = await issue(c, { storeId: 'store-1', deviceId });
      ids.push(await pairDevice('http://localhost:3000', json.code, fetchFn));
    }
    const mk = (id: (typeof ids)[number], t: number) => {
      const store = new MemoryEventStore({
        storeId: id.storeId,
        deviceId: id.deviceId,
        now: () => new Date(t++).toISOString(),
      });
      const engine = new SyncEngine({
        store,
        transport: new HttpTransport('http://localhost:3000', id.token, fetchFn),
        storeId: id.storeId,
        deviceId: id.deviceId,
        intervalMs: 1000,
      });
      return { store, engine };
    };
    const a = mk(ids[0]!, 1000);
    const b = mk(ids[1]!, 2000);
    await a.store.appendMany([draft(1)]);
    await a.store.appendMany([draft(2)]);
    await b.store.appendMany([draft(3)]);
    await a.engine.syncNow();
    await b.engine.syncNow();
    await a.engine.syncNow();
    expect(a.engine.getStatus().state).toBe('synced');
    expect(b.engine.getStatus().state).toBe('synced');
    expect(await a.store.all()).toHaveLength(3);
    expect(await b.store.all()).toHaveLength(3);
  });
});

describeRepos('pair CLI', () => {
  it('parses arguments after a pnpm separator', () => {
    expect(parsePairArgs(['--', '--store', 'store-1'], {})).toMatchObject({
      store: 'store-1',
      url: 'http://localhost:3000',
    });
    expect(() => parsePairArgs([], {})).toThrow(/Usage/);
  });

  it('asks the admin endpoint for a code', async () => {
    const c = await setup();
    const out = await runPair({ store: 'store-1', url: 'http://x' }, ADMIN, (async (
      url: string,
      init: { method: string; headers: Record<string, string>; body: string },
    ) => {
      const res = await c.app.inject({
        method: 'POST',
        url: new URL(url).pathname,
        headers: init.headers,
        payload: init.body,
      });
      return { ok: res.statusCode < 300, status: res.statusCode, json: async () => res.json() };
    }) as unknown as typeof fetch);
    expect(out.code).toHaveLength(8);
    await expect(runPair({ store: 's', url: 'http://x' }, undefined)).rejects.toThrow(
      /KILO_ADMIN_TOKEN/,
    );
  });
});
