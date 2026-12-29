import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { buildStatus } from './launcher';
import { lanUrls } from './lan-urls';
import { sha256Hex } from './pairing';
import { MemoryServerEventRepository } from './repository';

const ADDRESSES = ['127.0.0.1', '100.64.0.5', '172.20.0.2', '10.0.0.4', '192.168.1.20'];

describe('lanUrls', () => {
  it('keeps store-LAN addresses only, private ranges first, never loopback', () => {
    expect(lanUrls(['169.254.3.4', ...ADDRESSES, '8.8.8.8'], 3000)).toEqual([
      'http://192.168.1.20:3000',
      'http://10.0.0.4:3000',
      'http://172.20.0.2:3000',
      'http://169.254.3.4:3000',
    ]);
    expect(lanUrls(['127.0.0.1', '100.64.0.5'], 3000)).toEqual([]);
  });
});

const apps: ReturnType<typeof buildApp>[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

async function ask(path: 'join-codes' | 'mobile-pairing-codes', addresses: string[]) {
  const repository = new MemoryServerEventRepository();
  const app = buildApp({
    repository,
    tokens: new DeviceTokens({}),
    addresses: () => addresses,
  });
  apps.push(app);
  await repository.saveToken({
    tokenHash: sha256Hex('manager-token'),
    storeId: 'store-1',
    deviceId: 'dev-manager',
    role: 'manager',
    createdAt: 0,
  });
  // Port 0: the response must carry the port the server really listens on.
  await app.listen({ port: 0, host: '127.0.0.1' });
  const { port } = app.server.address() as { port: number };
  const res = await app.inject({
    method: 'POST',
    url: `/v1/stores/store-1/${path}`,
    headers: { authorization: 'Bearer manager-token' },
    ...(path === 'join-codes' ? { payload: { role: 'till' } } : {}),
  });
  expect(res.statusCode).toBe(200);
  return { port, urls: (res.json() as { lanUrls: string[] }).lanUrls };
}

describe.each(['join-codes', 'mobile-pairing-codes'] as const)('lanUrls of %s', (path) => {
  it('lists the LAN addresses on the listening port, the same list as the launcher', async () => {
    const { port, urls } = await ask(path, ADDRESSES);
    expect(urls).toEqual([
      `http://192.168.1.20:${port}`,
      `http://10.0.0.4:${port}`,
      `http://172.20.0.2:${port}`,
    ]);
    expect(urls).toEqual(
      buildStatus({
        version: 'dev',
        port,
        configured: true,
        token: undefined,
        addresses: ADDRESSES,
        configPath: '/x',
      }).lanUrls,
    );
  });

  it('is empty without a LAN address', async () => {
    expect((await ask(path, ['127.0.0.1', '100.64.0.5'])).urls).toEqual([]);
    expect((await ask(path, [])).urls).toEqual([]);
  });
});
