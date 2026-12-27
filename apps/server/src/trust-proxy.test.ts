// K-PLT-148: a hop count in `KILO_TRUST_PROXY` gives the per-address limits the client address.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_FAILURE_LIMIT, buildApp } from './app';
import { RATE_LIMITS } from './ordering';

const ADMIN = 'admin-token-for-tests';
const PROXY = '10.0.0.1';
const CLIENT_A = '203.0.113.1';
const CLIENT_B = '203.0.113.2';

afterEach(() => {
  vi.unstubAllEnvs();
});

/** An app behind one proxy, configured as both kits do it. */
function behindProxy(hops = '1') {
  vi.stubEnv('KILO_TRUST_PROXY', hops);
  const app = buildApp({
    adminToken: ADMIN,
    now: () => 1_000_000,
    storeDir: null,
    storefrontStoreId: 'S',
  });
  const audit = (forwardedFor: string, token: string) =>
    app.inject({
      url: '/admin/stores/S/audit',
      remoteAddress: PROXY,
      headers: { 'x-forwarded-for': forwardedFor, authorization: `Bearer ${token}` },
    });
  const post = (url: string, forwardedFor: string, payload: object) =>
    app.inject({
      method: 'POST',
      url,
      remoteAddress: PROXY,
      headers: { 'x-forwarded-for': forwardedFor },
      payload,
    });
  return { app, audit, post };
}

describe('KILO_TRUST_PROXY=1', () => {
  it('throttles wrong admin tokens per client address', async () => {
    const { audit } = behindProxy();
    for (let i = 0; i < ADMIN_FAILURE_LIMIT.max; i++)
      expect((await audit(CLIENT_A, 'wrong')).statusCode).toBe(401);
    expect((await audit(CLIENT_A, ADMIN)).statusCode).toBe(429);
    expect((await audit(CLIENT_B, ADMIN)).statusCode).toBe(200);
  });

  it('ignores the entries a client adds on the left of X-Forwarded-For', async () => {
    const { audit } = behindProxy();
    for (let i = 0; i < ADMIN_FAILURE_LIMIT.max; i++)
      await audit(`198.51.100.${i}, ${CLIENT_A}`, 'wrong');
    expect((await audit(`198.51.100.99, ${CLIENT_A}`, ADMIN)).statusCode).toBe(429);
    // Claiming another client's address does not inherit its lockout nor escape one's own.
    expect((await audit(`${CLIENT_A}, ${CLIENT_B}`, ADMIN)).statusCode).toBe(200);
  });

  it.each([
    { name: 'orders', url: '/v1/public/orders', limit: RATE_LIMITS.order },
    { name: 'sign-in', url: '/v1/public/sessions', limit: RATE_LIMITS.signin },
  ])('limits $name per client address', async ({ url, limit }) => {
    const { post } = behindProxy();
    for (let i = 0; i < limit.max; i++)
      expect((await post(url, CLIENT_A, {})).statusCode).not.toBe(429);
    expect((await post(url, CLIENT_A, {})).statusCode).toBe(429);
    expect((await post(url, `198.51.100.1, ${CLIENT_A}`, {})).statusCode).toBe(429);
    expect((await post(url, CLIENT_B, {})).statusCode).not.toBe(429);
  });

  it.each([
    { hops: '0', expected: PROXY },
    { hops: '1', expected: CLIENT_B },
    { hops: '2', expected: CLIENT_A },
  ])('with hop count $hops, req.ip is $expected', async ({ hops, expected }) => {
    const { app } = behindProxy(hops);
    app.get('/test-ip', async (req) => ({ ip: req.ip }));
    const res = await app.inject({
      url: '/test-ip',
      remoteAddress: PROXY,
      headers: { 'x-forwarded-for': `198.51.100.1, ${CLIENT_A}, ${CLIENT_B}` },
    });
    expect(res.json()).toEqual({ ip: expected });
  });
});
