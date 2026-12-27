// K-PLT-146: throttle of wrong admin tokens on `/admin/*`.
import { describe, expect, it } from 'vitest';
import { ADMIN_FAILURE_LIMIT, buildApp } from './app.js';

const ADMIN = 'admin-token-for-tests';
const { max, windowMs } = ADMIN_FAILURE_LIMIT;

function setup() {
  let t = 1_000_000;
  const app = buildApp({ adminToken: ADMIN, now: () => t });
  const get = (token?: string, ip = '10.0.0.1', url = '/admin/stores/store-1/audit') =>
    app.inject({
      url,
      remoteAddress: ip,
      ...(token === undefined ? {} : { headers: { authorization: `Bearer ${token}` } }),
    });
  return { app, get, advance: (ms: number) => (t += ms) };
}

describe('admin token throttle', () => {
  it('answers 429 after too many wrong tokens, right token included, until the window ends', async () => {
    const { get, advance } = setup();
    for (let i = 0; i < max; i++) {
      const r = await get('wrong');
      expect([r.statusCode, r.json()]).toEqual([401, { error: 'unauthorized' }]);
    }
    for (const token of ['wrong', ADMIN, undefined]) {
      const r = await get(token);
      expect([r.statusCode, r.json()]).toEqual([429, { error: 'too_many_attempts' }]);
      expect(r.headers['retry-after']).toBe(String(windowMs / 1000));
    }
    // Every admin route shares the count.
    expect((await get(ADMIN, '10.0.0.1', '/admin/stores/store-1/archives')).statusCode).toBe(429);
    // Another address is not affected.
    expect((await get(ADMIN, '10.0.0.2')).statusCode).toBe(200);
    advance(windowMs);
    expect((await get(ADMIN)).statusCode).toBe(200);
  });

  it('does not count requests without a token, nor successful ones', async () => {
    const { get } = setup();
    for (let i = 0; i < max * 2; i++) expect((await get()).statusCode).toBe(401);
    for (let i = 0; i < max * 2; i++) expect((await get(ADMIN)).statusCode).toBe(200);
    for (let i = 0; i < max - 1; i++) await get('wrong');
    expect((await get(ADMIN)).statusCode).toBe(200);
  });
});
