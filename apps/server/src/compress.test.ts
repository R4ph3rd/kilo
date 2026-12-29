// K-PLT-162: pull answers are gzipped for the clients that accept it.
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HttpTransport, MemoryEventStore } from '../../../packages/db/src/index';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { acceptsGzip, GZIP_MIN_BYTES } from './compress';

const app = buildApp({
  tokens: new DeviceTokens({ tok: { storeId: 'S', deviceId: 'A' } }),
});
let base = '';
const store = new MemoryEventStore({ storeId: 'S', deviceId: 'A' });

beforeAll(async () => {
  await app.listen({ host: '127.0.0.1', port: 0 });
  base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  await store.appendMany(
    Array.from({ length: 50 }, (_, n) => ({
      type: 'settings.changed' as const,
      actor: 'u',
      payload: { key: 'k', value: n },
    })),
  );
  await new HttpTransport(base, 'tok').push('S', 'A', await store.all());
});
afterAll(() => app.close());

/** A raw GET: unlike `fetch`, it neither asks for gzip nor decompresses by itself. */
function get(path: string, headers: Record<string, string> = {}) {
  return new Promise<{ headers: Record<string, unknown>; body: Buffer }>((resolve, reject) => {
    request(base + path, { headers: { authorization: 'Bearer tok', ...headers } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => resolve({ headers: res.headers, body: Buffer.concat(chunks) }));
    })
      .on('error', reject)
      .end();
  });
}

describe('compressed pulls', () => {
  it('gzips a large page when accepted, and only then', async () => {
    const plain = await get('/v1/stores/S/events');
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(plain.headers['content-type']).toContain('application/json');
    const zipped = await get('/v1/stores/S/events', { 'accept-encoding': 'gzip, deflate, br' });
    expect(zipped.headers['content-encoding']).toBe('gzip');
    expect(zipped.headers['vary']).toContain('Accept-Encoding');
    expect(Number(zipped.headers['content-length'])).toBe(zipped.body.length);
    expect(zipped.body.length).toBeLessThan(plain.body.length / 2);
    expect(gunzipSync(zipped.body).toString()).toBe(plain.body.toString());
    const refused = await get('/v1/stores/S/events', { 'accept-encoding': 'gzip;q=0' });
    expect(refused.body.toString()).toBe(plain.body.toString());
  });

  it('keeps the CORS vary and leaves a small answer alone', async () => {
    const res = await get('/v1/stores/S/events?after=50', {
      'accept-encoding': 'gzip',
      origin: 'tauri://localhost',
    });
    expect(res.body.length).toBeLessThan(GZIP_MIN_BYTES);
    expect(res.headers['content-encoding']).toBeUndefined();
    expect(res.headers['vary']).toBe('Origin, Accept-Encoding');
  });

  it('is read transparently by the sync transport', async () => {
    const page = await new HttpTransport(base, 'tok').pull('S', 0, 500);
    expect(page.events).toEqual(await store.all());
  });

  it('reads Accept-Encoding', () => {
    expect(['gzip', 'br, GZIP;q=0.5', '*'].map(acceptsGzip)).toEqual([true, true, true]);
    expect([undefined, '', 'br', 'gzip;q=0', '*;q=0'].map(acceptsGzip)).toEqual(
      Array(5).fill(false),
    );
  });
});
