import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { parseConfig } from './config';
import { parseAllowedOrigins } from './cors';

const tokens = () => new DeviceTokens({ tokA: { storeId: 'S', deviceId: 'A' } });
const build = (allowedOrigins?: string[]) =>
  buildApp({ tokens: tokens(), ...(allowedOrigins ? { allowedOrigins } : {}) });

afterEach(() => {
  delete process.env.KILO_ALLOWED_ORIGINS;
});

describe('CORS', () => {
  it('answers a preflight on any route with 204 and the allowed headers', async () => {
    const app = build();
    for (const url of ['/health', '/v1/stores/S/events', '/setup/status', '/nope']) {
      const res = await app.inject({
        method: 'OPTIONS',
        url,
        headers: {
          origin: 'tauri://localhost',
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'authorization, content-type, x-kilo-setup-token',
        },
      });
      expect(res.statusCode).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe('tauri://localhost');
      expect(res.headers['access-control-allow-methods']).toContain('POST');
      const allowHeaders = String(res.headers['access-control-allow-headers']);
      for (const h of ['authorization', 'content-type', 'x-kilo-setup-token']) {
        expect(allowHeaders).toContain(h);
      }
      expect(res.headers['access-control-max-age']).toBeDefined();
      expect(res.headers.vary).toContain('Origin');
      expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    }
  });

  it.each([
    'tauri://localhost',
    'http://tauri.localhost',
    'https://tauri.localhost',
    'capacitor://localhost',
    'http://localhost',
    'https://localhost',
    'http://localhost:4173',
    'http://127.0.0.1:5173',
  ])('allows the app shell origin %s', async (origin) => {
    const res = await build().inject({ method: 'GET', url: '/health', headers: { origin } });
    expect(res.statusCode).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
  });

  it('gives a disallowed origin no CORS headers and leaves the request unchanged', async () => {
    const app = build();
    const res = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { origin: 'https://evil.example' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    const pre = await app.inject({
      method: 'OPTIONS',
      url: '/health',
      headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' },
    });
    expect(pre.headers['access-control-allow-origin']).toBeUndefined();
    expect(pre.headers['access-control-allow-methods']).toBeUndefined();
  });

  it('does not touch requests without an Origin', async () => {
    const res = await build().inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('carries the origin on 4xx answers and exposes Retry-After', async () => {
    const app = build();
    const origin = 'http://localhost:5173';
    const unauthorized = await app.inject({
      method: 'GET',
      url: '/v1/stores/S/events',
      headers: { origin },
    });
    expect(unauthorized.statusCode).toBe(401);
    expect(unauthorized.headers['access-control-allow-origin']).toBe(origin);
    const notFound = await app.inject({ method: 'GET', url: '/nope', headers: { origin } });
    expect(notFound.statusCode).toBe(404);
    expect(notFound.headers['access-control-allow-origin']).toBe(origin);

    let limited: Awaited<ReturnType<typeof app.inject>> | undefined;
    for (let i = 0; i < 30 && limited?.statusCode !== 429; i++) {
      limited = await app.inject({
        method: 'POST',
        url: '/pair',
        headers: { origin },
        payload: { code: 'AAAA-AAAA' },
      });
    }
    expect(limited?.statusCode).toBe(429);
    expect(limited?.headers['retry-after']).toBeDefined();
    expect(limited?.headers['access-control-allow-origin']).toBe(origin);
    expect(String(limited?.headers['access-control-expose-headers']).toLowerCase()).toContain(
      'retry-after',
    );
  });

  it('adds origins from options and from KILO_ALLOWED_ORIGINS', async () => {
    process.env.KILO_ALLOWED_ORIGINS = 'https://shop.example, https://b.example/';
    const app = build(['https://cfg.example']);
    for (const origin of ['https://shop.example', 'https://b.example', 'https://cfg.example']) {
      const res = await app.inject({ method: 'GET', url: '/health', headers: { origin } });
      expect(res.headers['access-control-allow-origin']).toBe(origin);
    }
    const other = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { origin: 'https://other.example' },
    });
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows any origin only with an explicit *, and still echoes the origin', async () => {
    const res = await build(['*']).inject({
      method: 'GET',
      url: '/health',
      headers: { origin: 'https://any.example' },
    });
    expect(res.headers['access-control-allow-origin']).toBe('https://any.example');
  });

  it('parses the env list and the config file field', () => {
    expect(parseAllowedOrigins(' a , ,b/ ')).toEqual(['a', 'b']);
    expect(parseAllowedOrigins(undefined)).toEqual([]);
    const base = { version: 1, databaseUrl: 'postgres://x' };
    expect(parseConfig({ ...base, allowedOrigins: ['https://a.example'] }).allowedOrigins).toEqual([
      'https://a.example',
    ]);
    expect(parseConfig(base).allowedOrigins).toBeUndefined();
    expect(() => parseConfig({ ...base, allowedOrigins: 'x' })).toThrow();
    expect(() => parseConfig({ ...base, allowedOrigins: [1] })).toThrow();
  });
});
