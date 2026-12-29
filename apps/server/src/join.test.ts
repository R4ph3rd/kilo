import { expect, it } from 'vitest';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { JOIN_CODE_MAX_WRONG_TRIES, JoinCodes } from './join';
import { sha256Hex } from './pairing';
import { describeRepos, newRepo } from './test-support';

const MANAGER = 'manager-token';

async function setup(opts: { trustProxy?: boolean } = {}) {
  const repository = await newRepo();
  let clock = 1_000_000;
  const app = buildApp({
    repository,
    tokens: new DeviceTokens({}),
    now: () => clock,
    ...opts,
  });
  for (const [token, role] of [
    [MANAGER, 'manager'],
    ['register-token', 'register'],
  ] as const) {
    await repository.saveToken({
      tokenHash: sha256Hex(token),
      storeId: 'store-1',
      deviceId: `dev-${role}`,
      role,
      createdAt: clock,
    });
  }
  return { app, repository, advance: (ms: number) => (clock += ms) };
}
type Ctx = Awaited<ReturnType<typeof setup>>;

const create = (c: Ctx, role: unknown = 'till', token = MANAGER, storeId = 'store-1') =>
  c.app.inject({
    method: 'POST',
    url: `/v1/stores/${storeId}/join-codes`,
    headers: { authorization: `Bearer ${token}` },
    payload: { role },
  });
const codeOf = async (c: Ctx, role = 'till') => (await create(c, role)).json().code as string;
const join = (
  c: Ctx,
  code: unknown,
  remoteAddress = '192.168.1.30',
  headers: Record<string, string> = {},
  extra: object = {},
) =>
  c.app.inject({
    method: 'POST',
    url: '/join',
    payload: { code, deviceName: 'Caisse 2', ...extra },
    remoteAddress,
    headers,
  });
const wrong = (code: string) => (code === '000000' ? '000001' : '000000');

it('keeps leading zeros, 6 digits', () => {
  const codes = new JoinCodes();
  const made = Array.from({ length: 300 }, () => codes.create('s', 'mobile', 0).code);
  expect(made.every((code) => /^\d{6}$/.test(code))).toBe(true);
  expect(made.some((code) => code.startsWith('0'))).toBe(true);
});

describeRepos('join codes', () => {
  it('only a manager device of the store creates one', async () => {
    const c = await setup();
    expect((await create(c, 'till', 'nope')).statusCode).toBe(401);
    expect((await create(c, 'till', 'register-token')).statusCode).toBe(403);
    expect((await create(c, 'till', MANAGER, 'store-2')).statusCode).toBe(403);
    expect((await create(c, 'manager')).statusCode).toBe(400);
    const res = await create(c);
    expect(res.json()).toMatchObject({
      storeId: 'store-1',
      role: 'till',
      deviceRole: 'register',
      expiresAt: new Date(1_000_000 + 10 * 60_000).toISOString(),
    });
    expect(res.json().code).toMatch(/^\d{6}$/);
  });

  it.each([
    ['till', 'register'],
    ['back-office', 'manager'],
    ['phone', 'mobile'],
  ])('pairs a %s as %s, once, with the same answer as /pair', async (joinRole, role) => {
    const c = await setup();
    const code = await codeOf(c, joinRole);
    const res = await join(c, code);
    expect(res.statusCode).toBe(200);
    const paired = res.json();
    expect(Object.keys(paired).sort()).toEqual(['deviceId', 'role', 'storeId', 'token']);
    expect(paired).toMatchObject({ storeId: 'store-1', role });
    expect(paired.deviceId.startsWith('mobile-')).toBe(role === 'mobile');
    expect(await c.repository.findToken(sha256Hex(paired.token))).toMatchObject({
      label: 'Caisse 2',
      role,
    });
    expect((await join(c, code)).statusCode).toBe(400);
  });

  it('lets a phone reclaim its device id', async () => {
    const c = await setup();
    const first = (await join(c, await codeOf(c, 'phone'))).json();
    const again = await join(
      c,
      await codeOf(c, 'phone'),
      '192.168.1.30',
      {},
      {
        deviceId: first.deviceId,
      },
    );
    expect(again.json().deviceId).toBe(first.deviceId);
    expect(await c.repository.findToken(sha256Hex(first.token))).toBeUndefined();
  });

  it('expires after 10 minutes', async () => {
    const c = await setup();
    const code = await codeOf(c);
    c.advance(10 * 60_000);
    expect((await join(c, code)).json()).toEqual({ error: 'invalid_code' });
  });

  it('keeps at most 3 live codes, the oldest retired', async () => {
    const c = await setup();
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push(await codeOf(c));
    expect((await join(c, codes[0])).statusCode).toBe(400);
    for (const code of codes.slice(1)) expect((await join(c, code)).statusCode).toBe(200);
  });

  it('locks a peer for 15 minutes after 5 wrong tries', async () => {
    const c = await setup();
    const code = await codeOf(c);
    for (let i = 0; i < 5; i++) expect((await join(c, wrong(code))).statusCode).toBe(400);
    const locked = await join(c, code);
    expect(locked.statusCode).toBe(429);
    expect(locked.headers['retry-after']).toBe('900');
    expect((await join(c, code, '192.168.1.31')).statusCode).toBe(200);
    c.advance(15 * 60_000);
    expect((await join(c, await codeOf(c))).statusCode).toBe(200);
  });

  it('retires a code after too many wrong tries across peers', async () => {
    const c = await setup();
    const code = await codeOf(c);
    for (let i = 0; i < JOIN_CODE_MAX_WRONG_TRIES; i++) {
      await join(c, wrong(code), `10.0.0.${i + 1}`);
    }
    expect((await join(c, code)).statusCode).toBe(400);
  });

  it('answers only to the store network, whatever trustProxy says', async () => {
    const c = await setup({ trustProxy: true });
    const code = await codeOf(c);
    for (const peer of ['8.8.8.8', '100.64.0.1', '::ffff:8.8.8.8', '2001:db8::1']) {
      expect((await join(c, code, peer)).statusCode).toBe(403);
    }
    // Through a proxy (its own address is local), even claiming a LAN client.
    const relayed: Record<string, string>[] = [
      { 'x-forwarded-for': '192.168.1.9' },
      { 'x-real-ip': '8.8.8.8' },
    ];
    for (const headers of relayed) {
      expect((await join(c, code, '127.0.0.1', headers)).statusCode).toBe(403);
    }
    expect((await join(c, code, '::ffff:192.168.1.30')).statusCode).toBe(200);
  });

  it('spends no try and no code on a malformed request', async () => {
    const c = await setup();
    const code = await codeOf(c);
    for (let i = 0; i < 8; i++) {
      const res = await c.app.inject({
        method: 'POST',
        url: '/join',
        headers: { 'content-type': 'text/plain' },
        payload: code,
        remoteAddress: '192.168.1.30',
      });
      expect(res.statusCode).toBe(400);
      expect((await join(c, code, '192.168.1.30', {}, { deviceName: '' })).statusCode).toBe(400);
    }
    expect((await join(c, code)).statusCode).toBe(200);
  });

  it('forgets codes on restart', async () => {
    const c = await setup();
    const code = await codeOf(c);
    const restarted = buildApp({ repository: c.repository, tokens: new DeviceTokens({}) });
    const res = await restarted.inject({
      method: 'POST',
      url: '/join',
      payload: { code, deviceName: 'x' },
      remoteAddress: '192.168.1.30',
    });
    expect(res.statusCode).toBe(400);
  });
});
