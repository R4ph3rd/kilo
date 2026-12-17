import { GENESIS_HASH, hashEvent, type KiloEvent, type UnhashedEvent } from '@kilo/core';
import { buildApp } from '@kilo/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StoreLoadError, fetchStorefront, imageUrl, type StoreConfig } from './api';

// The store's fetch path against the real server app (in-memory repository, no PostgreSQL).
const vector = JSON.parse(
  // Vitest runs with the app directory as cwd.
  readFileSync(resolve(process.cwd(), '../../packages/core/src/storefront/vectors.json'), 'utf8'),
) as { events: Record<string, unknown>[] };

const TOKEN = 'store-test-token';
const config: StoreConfig = { apiBaseUrl: 'http://kilo.test', demo: false };

function appFetch(app: ReturnType<typeof buildApp>): typeof fetch {
  return (async (input: string, init?: RequestInit) => {
    const u = new URL(input);
    const res = await app.inject({
      method: 'GET',
      url: u.pathname + u.search,
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    return {
      ok: res.statusCode >= 200 && res.statusCode < 300,
      status: res.statusCode,
      headers: new Headers(res.headers as Record<string, string>),
      json: async () => res.json() as unknown,
    } as Response;
  }) as unknown as typeof fetch;
}

async function pushVector(app: ReturnType<typeof buildApp>): Promise<void> {
  const events: KiloEvent[] = [];
  let prevHash = GENESIS_HASH;
  for (const [i, e] of vector.events.entries()) {
    const unhashed = {
      ...e,
      id: `D-${String(e.id)}`,
      storeId: 'S',
      deviceId: 'D',
      seq: i + 1,
      actor: 'u1',
    } as unknown as UnhashedEvent;
    const hash = await hashEvent(prevHash, unhashed);
    events.push({ ...unhashed, prevHash, hash } as KiloEvent);
    prevHash = hash;
  }
  const res = await app.inject({
    method: 'POST',
    url: '/v1/stores/S/events',
    headers: { authorization: `Bearer ${TOKEN}` },
    payload: { deviceId: 'D', events },
  });
  expect(res.statusCode).toBe(200);
}

describe('store against the real server', () => {
  let previous: string | undefined;
  beforeEach(() => {
    previous = process.env.KILO_DEVICE_TOKENS;
    process.env.KILO_DEVICE_TOKENS = JSON.stringify({ [TOKEN]: { storeId: 'S', deviceId: 'D' } });
  });
  afterEach(() => {
    if (previous === undefined) delete process.env.KILO_DEVICE_TOKENS;
    else process.env.KILO_DEVICE_TOKENS = previous;
  });

  it('reports a store without events as not configured', async () => {
    const app = buildApp({ storeDir: null });
    await expect(fetchStorefront(config, appFetch(app))).rejects.toMatchObject({
      reason: 'not_configured',
    });
    await expect(fetchStorefront(config, appFetch(app))).rejects.toBeInstanceOf(StoreLoadError);
  });

  it('reads the projection and revalidates with the ETag (304 gives the same snapshot)', async () => {
    const app = buildApp({ storeDir: null });
    await pushVector(app);
    const first = await fetchStorefront(config, appFetch(app));
    expect(first.storefront.products.length).toBeGreaterThan(0);
    expect(first.etag).toMatch(/^"?W?\/?.+/);
    let sent: Record<string, string> | undefined;
    const spy = appFetch(app);
    const second = await fetchStorefront(
      config,
      (async (u: string, init?: RequestInit) => {
        sent = init?.headers as Record<string, string>;
        return spy(u, init);
      }) as typeof fetch,
      first,
    );
    expect(sent?.['If-None-Match']).toBe(first.etag);
    expect(second).toBe(first);
  });

  it('builds image URLs on the public route', () => {
    expect(imageUrl(config, 'abc-1')).toBe('http://kilo.test/v1/public/images/abc-1');
    expect(imageUrl(config, undefined)).toBeUndefined();
  });
});
