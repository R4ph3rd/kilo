import { describe, expect, it } from 'vitest';
import {
  SETUP_CODE_ALPHABET,
  SETUP_CODE_LENGTH,
  encodeSetupPayload,
  parseSetupPayload,
} from '@kilo/core';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { MOBILE_PAIRING_TTL_MS, PAIRING_ALPHABET, PAIRING_CODE_LENGTH } from './pairing';
import { describeRepos, newRepo } from './test-support';

const ADMIN = 'admin-secret';
const adminHeaders = { authorization: `Bearer ${ADMIN}` };

async function setup() {
  const repository = await newRepo();
  let clock = 1_000_000;
  const app = buildApp({
    repository,
    tokens: new DeviceTokens({ 'static-token': { storeId: 'store-1', deviceId: 'static-dev' } }),
    adminToken: ADMIN,
    now: () => clock,
  });
  const pairNew = async (role?: string, storeId = 'store-1') => {
    const issued = await app.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      headers: adminHeaders,
      payload: { storeId, ...(role ? { role } : {}) },
    });
    const { code } = issued.json() as { code: string };
    const paired = await app.inject({ method: 'POST', url: '/pair', payload: { code } });
    return paired.json() as { token: string; deviceId: string };
  };
  const ask = (token: string | undefined, storeId = 'store-1') =>
    app.inject({
      method: 'POST',
      url: `/v1/stores/${storeId}/mobile-pairing-codes`,
      ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
    });
  const pair = (code: string) => app.inject({ method: 'POST', url: '/pair', payload: { code } });
  return { app, pairNew, ask, pair, advance: (ms: number) => (clock += ms) };
}

it('keeps the server and core code formats aligned', () => {
  expect(SETUP_CODE_ALPHABET).toBe(PAIRING_ALPHABET);
  expect(SETUP_CODE_LENGTH).toBe(PAIRING_CODE_LENGTH);
});

describeRepos('mobile setup code', () => {
  it('a manager gets a code that pairs a mobile device, usable in a QR payload', async () => {
    const c = await setup();
    const manager = await c.pairNew();
    const res = await c.ask(manager.token);
    expect(res.statusCode).toBe(200);
    const body = res.json() as { code: string; storeId: string; role: string; expiresAt: string };
    expect(body.storeId).toBe('store-1');
    expect(body.role).toBe('mobile');
    expect(Date.parse(body.expiresAt)).toBe(1_000_000 + MOBILE_PAIRING_TTL_MS);
    const payload = encodeSetupPayload({
      url: 'http://192.168.1.10:3000',
      code: body.code,
      storeId: body.storeId,
    });
    const scanned = parseSetupPayload(payload);
    const paired = await c.pair(scanned.code);
    expect(paired.statusCode).toBe(200);
    const mobile = paired.json() as { storeId: string; deviceId: string; token: string };
    expect(mobile.storeId).toBe('store-1');
    expect(mobile.deviceId).toMatch(/^mobile-/);
    // The mobile token is a device token for its store, but not a manager.
    expect((await c.ask(mobile.token)).statusCode).toBe(403);
  });

  it('refuses register devices, static tokens, no token, bad token, other stores', async () => {
    const c = await setup();
    const register = await c.pairNew('register');
    expect((await c.ask(register.token)).statusCode).toBe(403);
    expect((await c.ask('static-token')).statusCode).toBe(403);
    expect((await c.ask(undefined)).statusCode).toBe(401);
    expect((await c.ask('nope')).statusCode).toBe(401);
    const manager = await c.pairNew();
    expect((await c.ask(manager.token, 'store-2')).statusCode).toBe(403);
  });

  it('refuses an invalid role on the admin endpoint', async () => {
    const c = await setup();
    const res = await c.app.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      headers: adminHeaders,
      payload: { storeId: 'store-1', role: 'root' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('the code is single use and expires after 5 minutes', async () => {
    const c = await setup();
    const manager = await c.pairNew();
    const a = (await c.ask(manager.token)).json() as { code: string };
    expect((await c.pair(a.code)).statusCode).toBe(200);
    expect((await c.pair(a.code)).statusCode).toBe(400);
    const b = (await c.ask(manager.token)).json() as { code: string };
    c.advance(MOBILE_PAIRING_TTL_MS);
    expect((await c.pair(b.code)).statusCode).toBe(400);
    expect(MOBILE_PAIRING_TTL_MS).toBe(300_000);
  });

  it('each request gives a different code and device', async () => {
    const c = await setup();
    const manager = await c.pairNew();
    const a = (await c.ask(manager.token)).json() as { code: string };
    const b = (await c.ask(manager.token)).json() as { code: string };
    expect(a.code).not.toBe(b.code);
  });

  describe('role and mobile identity reuse', () => {
    // Mobile codes come from a paired manager, like in production (device id `mobile-<uuid>`).
    const issue = async (
      c: Awaited<ReturnType<typeof setup>>,
      role: string,
      storeId = 'store-1',
    ) => {
      if (role === 'mobile') {
        const manager = await c.pairNew('manager', storeId);
        return (await c.ask(manager.token, storeId)).json() as { code: string };
      }
      return (
        await c.app.inject({
          method: 'POST',
          url: '/admin/pairing-codes',
          headers: adminHeaders,
          payload: { storeId, role },
        })
      ).json() as { code: string };
    };
    const pairWith = async (
      c: Awaited<ReturnType<typeof setup>>,
      role: string,
      deviceId?: string,
      storeId = 'store-1',
    ) => {
      const { code } = await issue(c, role, storeId);
      const res = await c.app.inject({
        method: 'POST',
        url: '/pair',
        payload: { code, ...(deviceId === undefined ? {} : { deviceId }) },
      });
      expect(res.statusCode).toBe(200);
      return res.json() as { storeId: string; deviceId: string; token: string; role: string };
    };

    it('returns the role for each role', async () => {
      const c = await setup();
      for (const role of ['manager', 'register', 'mobile']) {
        expect((await pairWith(c, role)).role).toBe(role);
      }
    });

    it('reuses a known mobile device id and revokes its previous token', async () => {
      const c = await setup();
      const first = await pairWith(c, 'mobile');
      const second = await pairWith(c, 'mobile', first.deviceId);
      expect(second.deviceId).toBe(first.deviceId);
      expect(second.role).toBe('mobile');
      expect(second.token).not.toBe(first.token);
      expect((await c.ask(first.token)).statusCode).toBe(401);
      expect((await c.ask(second.token)).statusCode).toBe(403);
      // The reused identity stays reusable.
      const third = await pairWith(c, 'mobile', first.deviceId);
      expect(third.deviceId).toBe(first.deviceId);
      expect((await c.ask(second.token)).statusCode).toBe(401);
    });

    it('never lets a mobile code take over another identity', async () => {
      const c = await setup();
      const register = await pairWith(c, 'register');
      const manager = await pairWith(c, 'manager');
      const otherStore = await pairWith(c, 'mobile', undefined, 'store-2');
      for (const wanted of [
        register.deviceId,
        manager.deviceId,
        otherStore.deviceId,
        'static-dev',
        'mobile-unknown',
        'mobile-../x',
        '',
      ]) {
        const res = await pairWith(c, 'mobile', wanted);
        expect(res.deviceId).toMatch(/^mobile-/);
        expect(res.deviceId).not.toBe(wanted);
      }
      // Register and manager tokens still work.
      expect((await c.ask(manager.token)).statusCode).toBe(200);
      expect((await c.ask(register.token)).statusCode).toBe(403);
    });

    it('ignores a non-string deviceId and ignores it for non-mobile codes', async () => {
      const c = await setup();
      const first = await pairWith(c, 'mobile');
      const { code } = await issue(c, 'mobile');
      const res = await c.app.inject({
        method: 'POST',
        url: '/pair',
        payload: { code, deviceId: 42 },
      });
      expect(res.statusCode).toBe(200);
      expect((res.json() as { deviceId: string }).deviceId).not.toBe(first.deviceId);
      const reg = await pairWith(c, 'register', first.deviceId);
      expect(reg.deviceId).not.toBe(first.deviceId);
      expect((await c.ask(first.token)).statusCode).toBe(403);
    });
  });
});
