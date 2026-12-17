import { describe, expect, it } from 'vitest';
import { HttpTransport, pairDevice, type SyncFetch } from './index';

const reply =
  (status: number, body: unknown): SyncFetch =>
  async () => ({
    status,
    json: async () => body,
  });

describe('pairDevice', () => {
  it('posts the code and returns the identity', async () => {
    let seen: { url: string; body?: string } | undefined;
    const id = await pairDevice('https://kilo.example/', 'ABCD2345', async (url, init) => {
      seen = { url, ...(init.body === undefined ? {} : { body: init.body }) };
      return { status: 200, json: async () => ({ storeId: 's', deviceId: 'd', token: 't' }) };
    });
    expect(id).toEqual({ storeId: 's', deviceId: 'd', token: 't', role: 'manager' });
    expect(seen).toEqual({
      url: 'https://kilo.example/pair',
      body: JSON.stringify({ code: 'ABCD2345' }),
    });
  });

  it('returns the server role and sends the previous mobile device id', async () => {
    let body: string | undefined;
    const id = await pairDevice(
      'https://kilo.example',
      'ABCD2345',
      async (_url, init) => {
        body = init.body;
        return {
          status: 200,
          json: async () => ({ storeId: 's', deviceId: 'mobile-1', token: 't', role: 'mobile' }),
        };
      },
      'mobile-1',
    );
    expect(id.role).toBe('mobile');
    expect(body).toBe(JSON.stringify({ code: 'ABCD2345', deviceId: 'mobile-1' }));
  });

  it('maps refusals, network errors and malformed answers to TransportError', async () => {
    await expect(
      pairDevice('https://x', 'c', reply(400, { error: 'invalid_code' })),
    ).rejects.toMatchObject({
      status: 400,
    });
    await expect(pairDevice('https://x', 'c', reply(429, {}))).rejects.toMatchObject({
      status: 429,
    });
    await expect(pairDevice('https://x', 'c', reply(200, { storeId: 's' }))).rejects.toMatchObject({
      name: 'TransportError',
    });
    await expect(
      pairDevice('https://x', 'c', async () => {
        throw new Error('down');
      }),
    ).rejects.toMatchObject({ status: 0 });
  });

  it('refuses cleartext http except on the store LAN', async () => {
    const ok = reply(200, { storeId: 's', deviceId: 'd', token: 't' });
    await expect(pairDevice('http://kilo.example', 'c', ok)).rejects.toThrow(/https/);
    await expect(pairDevice('http://localhost:3000', 'c', ok)).resolves.toBeDefined();
    await expect(pairDevice('http://127.0.0.1:3000', 'c', ok)).resolves.toBeDefined();
    await expect(pairDevice('http://192.168.1.20:3000', 'c', ok)).resolves.toBeDefined();
    await expect(pairDevice('ftp://x', 'c', ok)).rejects.toThrow();
    await expect(pairDevice('not a url', 'c', ok)).rejects.toThrow();
  });
});

describe('HttpTransport URL policy', () => {
  it('refuses public http, allows LAN http', () => {
    expect(() => new HttpTransport('http://kilo.example', 't')).toThrow(/https/);
    expect(() => new HttpTransport('http://localhost:3000', 't')).not.toThrow();
    expect(() => new HttpTransport('http://127.0.0.1', 't')).not.toThrow();
    expect(() => new HttpTransport('https://kilo.example', 't')).not.toThrow();
  });
});
