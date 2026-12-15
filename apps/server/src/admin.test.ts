import { expect, it } from 'vitest';
import { buildApp, parseTrustProxy } from './app';
import { DeviceTokens } from './auth';
import { describeRepos, makeChain, newRepo } from './test-support';

const ADMIN = 'admin-secret';
const admin = { authorization: `Bearer ${ADMIN}` };

async function setup(trustProxy?: boolean) {
  const repository = await newRepo();
  const app = buildApp({
    repository,
    tokens: new DeviceTokens({}),
    adminToken: ADMIN,
    ...(trustProxy === undefined ? {} : { trustProxy }),
  });
  return { app, repository };
}
type Ctx = Awaited<ReturnType<typeof setup>>;

async function pairDevice(c: Ctx, deviceId: string, storeId = 'S') {
  const { code } = (
    await c.app.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      headers: admin,
      payload: { storeId, deviceId },
    })
  ).json() as { code: string };
  return (await c.app.inject({ method: 'POST', url: '/pair', payload: { code } })).json() as {
    token: string;
  };
}

const events = (c: Ctx, token: string, method: 'GET' | 'POST', deviceId = 'A') =>
  c.app.inject({
    method,
    url: '/v1/stores/S/events',
    headers: { authorization: `Bearer ${token}` },
    ...(method === 'POST' ? { payload: { deviceId, events: [] } } : {}),
  });

describeRepos('POST /admin/devices/:deviceId/revoke (R2-3)', () => {
  it('refuses the token afterwards, on every route', async () => {
    const c = await setup();
    const { token } = await pairDevice(c, 'A');
    expect((await events(c, token, 'GET')).statusCode).toBe(200);
    const res = await c.app.inject({
      method: 'POST',
      url: '/admin/devices/A/revoke',
      headers: admin,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ revoked: 1 });
    expect((await events(c, token, 'GET')).statusCode).toBe(401);
    expect((await events(c, token, 'POST')).statusCode).toBe(401);
  });

  it('only revokes the named device, and a new pairing works again', async () => {
    const c = await setup();
    const a = await pairDevice(c, 'A');
    const b = await pairDevice(c, 'B');
    await c.app.inject({ method: 'POST', url: '/admin/devices/A/revoke', headers: admin });
    expect((await events(c, a.token, 'GET')).statusCode).toBe(401);
    expect((await events(c, b.token, 'GET')).statusCode).toBe(200);
    const again = await pairDevice(c, 'A');
    expect((await events(c, again.token, 'GET')).statusCode).toBe(200);
  });

  it('is admin-only, 404 for an unknown device, and can be scoped by store', async () => {
    const c = await setup();
    const a = await pairDevice(c, 'A');
    const url = '/admin/devices/A/revoke';
    expect((await c.app.inject({ method: 'POST', url })).statusCode).toBe(401);
    expect(
      (await c.app.inject({ method: 'POST', url, headers: { authorization: 'Bearer nope' } }))
        .statusCode,
    ).toBe(401);
    expect(
      (await c.app.inject({ method: 'POST', url: '/admin/devices/ghost/revoke', headers: admin }))
        .statusCode,
    ).toBe(404);
    expect(
      (await c.app.inject({ method: 'POST', url: '/admin/devices/bad id/revoke', headers: admin }))
        .statusCode,
    ).toBe(400);
    const other = await c.app.inject({
      method: 'POST',
      url,
      headers: admin,
      payload: { storeId: 'T' },
    });
    expect(other.statusCode).toBe(404);
    expect((await events(c, a.token, 'GET')).statusCode).toBe(200);
    const mine = await c.app.inject({
      method: 'POST',
      url,
      headers: admin,
      payload: { storeId: 'S' },
    });
    expect(mine.json()).toEqual({ revoked: 1 });
  });

  it('is disabled (503) without an admin token', async () => {
    const app = buildApp({ repository: await newRepo(), tokens: new DeviceTokens({}) });
    const res = await app.inject({ method: 'POST', url: '/admin/devices/A/revoke' });
    expect(res.statusCode).toBe(503);
  });

  it('keeps already stored events', async () => {
    const c = await setup();
    const { token } = await pairDevice(c, 'A');
    await c.repository.addAll('S', await makeChain('A', 2));
    await c.app.inject({ method: 'POST', url: '/admin/devices/A/revoke', headers: admin });
    expect(await c.repository.head('S')).toBe(2);
    expect((await events(c, token, 'GET')).statusCode).toBe(401);
  });
});

describeRepos('pairing lockout behind a proxy (R2-3)', () => {
  const bad = (c: Ctx, remoteAddress: string, xff?: string) =>
    c.app.inject({
      method: 'POST',
      url: '/pair',
      remoteAddress,
      headers: xff ? { 'x-forwarded-for': xff } : {},
      payload: { code: 'AAAAAAAA' },
    });

  it('without trustProxy, X-Forwarded-For is ignored: spoofing cannot dodge the lockout', async () => {
    const c = await setup();
    for (let i = 0; i < 5; i++)
      expect((await bad(c, '10.0.0.1', `1.2.3.${i}`)).statusCode).toBe(400);
    expect((await bad(c, '10.0.0.1', '9.9.9.9')).statusCode).toBe(429);
  });

  it('with trustProxy, clients behind one proxy are locked out separately', async () => {
    const c = await setup(true);
    for (let i = 0; i < 5; i++) expect((await bad(c, '10.0.0.1', '1.1.1.1')).statusCode).toBe(400);
    expect((await bad(c, '10.0.0.1', '1.1.1.1')).statusCode).toBe(429);
    // Another real client behind the same proxy is not locked out.
    expect((await bad(c, '10.0.0.1', '2.2.2.2')).statusCode).toBe(400);
  });

  it('without trustProxy, everyone behind the proxy shares one key (the problem R2-3 fixes)', async () => {
    const c = await setup();
    for (let i = 0; i < 5; i++) await bad(c, '10.0.0.1', '1.1.1.1');
    expect((await bad(c, '10.0.0.1', '2.2.2.2')).statusCode).toBe(429);
  });
});

it('parseTrustProxy reads KILO_TRUST_PROXY', () => {
  expect(parseTrustProxy(undefined)).toBe(false);
  expect(parseTrustProxy('')).toBe(false);
  expect(parseTrustProxy('false')).toBe(false);
  expect(parseTrustProxy('true')).toBe(true);
  expect(parseTrustProxy('2')).toBe(2);
  expect(parseTrustProxy('10.0.0.0/8, 127.0.0.1')).toEqual(['10.0.0.0/8', '127.0.0.1']);
});
