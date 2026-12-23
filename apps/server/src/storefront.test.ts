import { readFileSync } from 'node:fs';
import {
  GENESIS_HASH,
  buildStorefront,
  hashEvent,
  storefrontSourceFrom,
  type KiloEvent,
  type UnhashedEvent,
} from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { sha256Hex } from './pairing';
import {
  IMAGE_MAX_BYTES,
  IMAGE_UPLOADS_PER_WINDOW,
  IMAGE_UPLOAD_WINDOW_MS,
  etagMatches,
} from './storefront';
import { tinyJpeg, tinyPng, tinyWebp } from './test-images';
import { TEST_DATABASE_URL, describeRepos, newPostgresRepository, newRepo } from './test-support';
import type { ServerEventRepository } from './repository';

interface Vector {
  now: string;
  events: Record<string, unknown>[];
  expected: { generatedAt: string } & Record<string, unknown>;
}
// Golden vector of the storefront projection, owned by @kilo/core.
const vector = JSON.parse(
  readFileSync(
    new URL('../../../packages/core/src/storefront/vectors.json', import.meta.url),
    'utf8',
  ),
) as Vector;
const NOW = Date.parse(vector.now);

/** The vector's events as one hash-chained device log (event order of the vector kept). */
async function chainOf(
  deviceId: string,
  raw: Record<string, unknown>[],
  storeId = 'S',
): Promise<KiloEvent[]> {
  const out: KiloEvent[] = [];
  let prevHash = GENESIS_HASH;
  for (const [i, e] of raw.entries()) {
    const unhashed = {
      ...e,
      id: `${deviceId}-${String(e.id)}`,
      storeId,
      deviceId,
      seq: i + 1,
      actor: 'u1',
    } as unknown as UnhashedEvent;
    const hash = await hashEvent(prevHash, unhashed);
    out.push({ ...unhashed, prevHash, hash } as KiloEvent);
    prevHash = hash;
  }
  return out;
}

async function seeded(repo: ServerEventRepository, opts: Parameters<typeof buildApp>[0] = {}) {
  let clock = NOW;
  const app = buildApp({
    repository: repo,
    tokens: new DeviceTokens({}),
    now: () => clock,
    storeDir: null,
    ...opts,
  });
  for (const [token, deviceId, role] of [
    ['tokManager', 'A', 'manager'],
    ['tokRegister', 'B', 'register'],
    ['tokMobile', 'M', 'mobile'],
  ] as const)
    if (!(await repo.findToken(sha256Hex(token))))
      await repo.saveToken({
        tokenHash: sha256Hex(token),
        storeId: 'S',
        deviceId,
        role,
        createdAt: 0,
      });
  const push = (token: string, deviceId: string, events: KiloEvent[]) =>
    app.inject({
      method: 'POST',
      url: '/v1/stores/S/events',
      headers: { authorization: `Bearer ${token}` },
      payload: { deviceId, events },
    });
  return {
    app,
    push,
    tick: (ms: number) => (clock += ms),
    get: (url = '/v1/public/storefront', headers: Record<string, string> = {}) =>
      app.inject({ method: 'GET', url, headers }),
  };
}

const expectedStorefront = (events: Record<string, unknown>[] = vector.events) =>
  buildStorefront(storefrontSourceFrom(events as unknown as KiloEvent[]), vector.now);

describeRepos('public storefront API', () => {
  it('404 for a store without events, 400 for a bad store id', async () => {
    const { get } = await seeded(await newRepo());
    expect((await get()).statusCode).toBe(404);
    expect((await get('/v1/public/stores/S/storefront')).json()).toEqual({
      error: 'store_not_found',
    });
    expect((await get('/v1/public/stores/a%20b/storefront')).statusCode).toBe(400);
  });

  it('needs no token and returns buildStorefront of the ingested events (golden vector)', async () => {
    const { push, get } = await seeded(await newRepo());
    expect((await push('tokManager', 'A', await chainOf('A', vector.events))).statusCode).toBe(200);
    const res = await get();
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(res.json()).toEqual(vector.expected);
    expect(res.json()).toEqual(expectedStorefront());
    const perStore = await get('/v1/public/stores/S/storefront');
    expect(perStore.body).toBe(res.body);
  });

  it('is order tolerant across devices and batches, and ignores duplicated pushes', async () => {
    const { push, get } = await seeded(await newRepo());
    const half = Math.floor(vector.events.length / 2);
    const first = await chainOf('A', vector.events.slice(0, half).map(clone));
    const rest = await chainOf('B', vector.events.slice(half).map(clone));
    // B (the later events) arrives first, A after, A once more, and in two batches.
    expect((await push('tokRegister', 'B', rest)).statusCode).toBe(200);
    expect((await push('tokManager', 'A', first.slice(0, 3))).statusCode).toBe(200);
    await get(); // the projection already folded a partial log
    expect((await push('tokManager', 'A', first.slice(0, 3))).json().duplicates).toBe(3);
    expect((await push('tokManager', 'A', first)).statusCode).toBe(200);
    expect((await push('tokManager', 'A', first)).json().accepted).toBe(0);
    expect((await get()).json()).toEqual(vector.expected);
  });

  it('sets a strong ETag, public cache headers, and answers 304 until the content changes', async () => {
    const { push, get, tick } = await seeded(await newRepo());
    const events = await chainOf('A', vector.events);
    await push('tokManager', 'A', events.slice(0, 20));
    const a = await get();
    expect(a.headers['cache-control']).toBe('public, max-age=30');
    const etag = String(a.headers.etag);
    expect(etag).toMatch(/^"[0-9a-f]{32}"$/);
    expect(etagMatches(etag, etag)).toBe(true);

    tick(10_000); // same content, later clock: same bytes, same ETag
    const same = await get('/v1/public/storefront', { 'if-none-match': etag });
    expect(same.statusCode).toBe(304);
    expect(same.body).toBe('');
    expect(same.headers.etag).toBe(etag);
    expect(
      (await get('/v1/public/storefront', { 'if-none-match': `W/${etag}, "x"` })).statusCode,
    ).toBe(304);
    expect((await get('/v1/public/storefront', { 'if-none-match': '*' })).statusCode).toBe(304);
    expect((await get('/v1/public/storefront', { 'if-none-match': '"other"' })).statusCode).toBe(
      200,
    );

    await push('tokManager', 'A', events.slice(20)); // new content: new ETag, full body again
    const b = await get('/v1/public/storefront', { 'if-none-match': etag });
    expect(b.statusCode).toBe(200);
    expect(b.headers.etag).not.toBe(etag);
  });

  it('does not replay the log for each request (incremental fold)', async () => {
    const repo = await newRepo();
    const { push, get } = await seeded(repo);
    const events = await chainOf('A', vector.events);
    await push('tokManager', 'A', events.slice(0, 30));
    await get();
    let pages = 0;
    const page = repo.page.bind(repo);
    repo.page = (...args) => {
      pages++;
      return page(...args);
    };
    for (let i = 0; i < 5; i++) await get();
    expect(pages).toBe(0);
    await push('tokManager', 'A', events.slice(30));
    await get();
    expect(pages).toBe(1);
  });

  it('is seeded from the repository when the server starts with events already stored', async () => {
    const repo = await newRepo();
    const one = await seeded(repo);
    await one.push('tokManager', 'A', await chainOf('A', vector.events));
    const restarted = await seeded(repo);
    expect((await restarted.get()).json()).toEqual(vector.expected);
  });

  it('exposes only the Storefront type: no cost, supplier, lot, ticket, device or quantity (D5)', async () => {
    const { push, get } = await seeded(await newRepo());
    await push('tokManager', 'A', await chainOf('A', vector.events));
    const body = (await get()).json() as Record<string, unknown>;
    const allowed: Record<string, string[]> = {
      '': ['store', 'categories', 'products', 'banners', 'offers', 'generatedAt'],
      store: ['name', 'address', 'phone', 'hours', 'pickupInfo'],
      categories: ['id', 'name', 'illustration'],
      products: [
        'id',
        'name',
        'description',
        'categoryId',
        'unit',
        'priceTtcMicros',
        'promo',
        'availability',
        'imageId',
        'featured',
        'sortRank',
      ],
      promo: ['priceTtcMicros', 'percentBps', 'offerId'],
      banners: ['id', 'title', 'text', 'imageId', 'link', 'startsAt', 'endsAt', 'order'],
      link: ['kind', 'targetId'],
      offers: [
        'id',
        'kind',
        'title',
        'description',
        'imageId',
        'validFrom',
        'validTo',
        'items',
        'priceTtcMicros',
        'regularPriceTtcMicros',
        'productIds',
        'percentBps',
      ],
      items: ['productId', 'name', 'quantity', 'unit'],
    };
    const check = (value: unknown, path: string) => {
      if (Array.isArray(value)) return value.forEach((v) => check(v, path));
      if (typeof value !== 'object' || value === null) return;
      for (const [k, v] of Object.entries(value)) {
        const group = path.split('.').pop()!;
        expect(allowed[group] ?? [], `${path}.${k}`).toContain(k);
        check(v, k);
      }
    };
    check(body, '');
    expect((body.products as unknown[]).length).toBeGreaterThan(0);
    // availability is a level, never a quantity
    for (const p of body.products as { availability: string }[])
      expect(['in_stock', 'low', 'out']).toContain(p.availability);
    expect(Object.keys(flattenKeys(body)).join(' ')).not.toMatch(
      /cost|margin|supplier|\blot|ticket|device|stock|purchase|storeId|actor|hash/i,
    );
  });

  it('picks the store: configured id, the only store, else 409 or 404', async () => {
    const repo = await newRepo();
    const { push, get, app } = await seeded(repo);
    await push('tokManager', 'A', await chainOf('A', vector.events));
    expect((await get()).statusCode).toBe(200);
    // a second store appears
    await repo.saveToken({
      tokenHash: sha256Hex('tokT'),
      storeId: 'T',
      deviceId: 'Z',
      role: 'manager',
      createdAt: 0,
    });
    await app.inject({
      method: 'POST',
      url: '/v1/stores/T/events',
      headers: { authorization: 'Bearer tokT' },
      payload: { deviceId: 'Z', events: await chainOf('Z', vector.events.slice(0, 2), 'T') },
    });
    await new Promise((r) => setTimeout(r, 0));
    const fresh = await seeded(repo);
    expect((await fresh.get()).statusCode).toBe(409);
    expect((await fresh.get()).json()).toEqual({ error: 'store_required' });
    expect((await fresh.get('/v1/public/stores/S/storefront')).statusCode).toBe(200);
    const pinned = await seeded(repo, { storefrontStoreId: 'S' });
    expect((await pinned.get()).json()).toEqual(vector.expected);
  });
});

const flattenKeys = (v: unknown, out: Record<string, true> = {}): Record<string, true> => {
  if (Array.isArray(v)) v.forEach((x) => flattenKeys(x, out));
  else if (typeof v === 'object' && v !== null)
    for (const [k, x] of Object.entries(v)) {
      out[k] = true;
      flattenKeys(x, out);
    }
  return out;
};
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describeRepos('public CORS', () => {
  it('allows the server origin and the configured origins on public routes only', async () => {
    const { push, get } = await seeded(await newRepo(), {
      storefrontOrigins: ['https://boutique.example'],
    });
    await push('tokManager', 'A', await chainOf('A', vector.events));
    const ok = await get('/v1/public/storefront', { origin: 'https://boutique.example' });
    expect(ok.headers['access-control-allow-origin']).toBe('https://boutique.example');
    expect(ok.headers.vary).toContain('Origin');
    expect(ok.headers['access-control-expose-headers']).toBe('etag');

    const same = await get('/v1/public/storefront', {
      origin: 'http://localhost:80',
      host: 'localhost:80',
    });
    expect(same.headers['access-control-allow-origin']).toBe('http://localhost:80');
    const sameLan = await get('/v1/public/storefront', {
      origin: 'http://192.168.1.20:3000',
      host: '192.168.1.20:3000',
    });
    expect(sameLan.headers['access-control-allow-origin']).toBe('http://192.168.1.20:3000');

    const other = await get('/v1/public/storefront', { origin: 'https://evil.example' });
    expect(other.statusCode).toBe(200);
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers the preflight of an allowed origin, refuses an unknown one, and never opens device routes', async () => {
    const { app } = await seeded(await newRepo(), {
      storefrontOrigins: ['https://boutique.example'],
    });
    const pre = await app.inject({
      method: 'OPTIONS',
      url: '/v1/public/storefront',
      headers: { origin: 'https://boutique.example', 'access-control-request-method': 'GET' },
    });
    expect(pre.statusCode).toBe(204);
    expect(pre.headers['access-control-allow-methods']).toBe('GET, HEAD, OPTIONS');
    expect(pre.headers['access-control-allow-headers']).toBe('if-none-match');
    const denied = await app.inject({
      method: 'OPTIONS',
      url: '/v1/public/storefront',
      headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' },
    });
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    const device = await app.inject({
      method: 'GET',
      url: '/v1/stores/S/archives',
      headers: { origin: 'https://boutique.example' },
    });
    expect(device.headers['access-control-allow-origin']).toBeUndefined();
    const images = await app.inject({
      method: 'POST',
      url: '/v1/storefront/images',
      headers: { origin: 'https://boutique.example', 'content-type': 'image/png' },
      payload: Buffer.from(tinyPng()),
    });
    expect(images.statusCode).toBe(401);
    expect(images.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows any origin only when * is configured', async () => {
    const { get } = await seeded(await newRepo(), { storefrontOrigins: ['*'] });
    const res = await get('/v1/public/images/00000000-0000-4000-8000-000000000000', {
      origin: 'https://anything.example',
    });
    expect(res.statusCode).toBe(404);
    expect(res.headers['access-control-allow-origin']).toBe('https://anything.example');
  });
});

describeRepos('product images', () => {
  const upload = (
    app: Awaited<ReturnType<typeof seeded>>['app'],
    body: Uint8Array | Buffer | string,
    type = 'image/png',
    token: string | null = 'tokManager',
  ) =>
    app.inject({
      method: 'POST',
      url: '/v1/storefront/images',
      headers: { 'content-type': type, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      payload: typeof body === 'string' ? body : Buffer.from(body),
    });

  it('stores an image from a manager device, and the same bytes give the same id', async () => {
    const { app } = await seeded(await newRepo());
    const a = await upload(app, tinyPng());
    expect(a.statusCode).toBe(201);
    const id = (a.json() as { imageId: string }).imageId;
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(a.json()).toEqual({ imageId: id });
    const b = await upload(app, tinyPng());
    expect(b.statusCode).toBe(200);
    expect(b.json()).toEqual({ imageId: id });
    const c = await upload(app, tinyPng(5, 5));
    expect((c.json() as { imageId: string }).imageId).not.toBe(id);
  });

  it('serves the image publicly, immutable, with its ETag, 304 and 404', async () => {
    const { app, get } = await seeded(await newRepo());
    const png = tinyPng();
    const id = ((await upload(app, png)).json() as { imageId: string }).imageId;
    const res = await get(`/v1/public/images/${id}`);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(String(res.headers.etag)).toMatch(/^"[0-9a-f]{64}"$/);
    expect(res.rawPayload.equals(Buffer.from(png))).toBe(true);
    const again = await get(`/v1/public/images/${id}`, {
      'if-none-match': String(res.headers.etag),
    });
    expect(again.statusCode).toBe(304);
    expect((await get(`/v1/public/images/${id.toUpperCase()}`)).statusCode).toBe(200);
    for (const bad of ['00000000-0000-4000-8000-000000000000', 'nope', '1; DROP TABLE x', '../x'])
      expect((await get(`/v1/public/images/${encodeURIComponent(bad)}`)).statusCode, bad).toBe(404);
  });

  it('accepts JPEG and WebP as well, each served with its own type', async () => {
    const { app, get } = await seeded(await newRepo());
    for (const [type, data] of [
      ['image/jpeg', tinyJpeg()],
      ['image/webp', tinyWebp()],
    ] as const) {
      const id = ((await upload(app, data, type)).json() as { imageId: string }).imageId;
      expect((await get(`/v1/public/images/${id}`)).headers['content-type']).toBe(type);
    }
  });

  it('checks the magic bytes against the declared type (415)', async () => {
    const { app } = await seeded(await newRepo());
    expect((await upload(app, tinyPng(), 'image/jpeg')).statusCode).toBe(415);
    expect((await upload(app, tinyJpeg(), 'image/webp')).statusCode).toBe(415);
    expect(
      (await upload(app, '<svg xmlns="http://www.w3.org/2000/svg"/>', 'image/png')).statusCode,
    ).toBe(415);
    expect((await upload(app, 'GIF89a......', 'image/gif')).statusCode).toBe(415);
    expect((await upload(app, '{"a":1}', 'application/json')).statusCode).toBe(415);
    expect((await upload(app, '', 'image/png')).statusCode).toBe(400);
  });

  it('limits the size to 2 MB (413)', async () => {
    const { app } = await seeded(await newRepo());
    const header = tinyPng();
    const at = Buffer.alloc(IMAGE_MAX_BYTES);
    at.set(header);
    expect((await upload(app, at)).statusCode).toBe(201);
    const over = Buffer.alloc(IMAGE_MAX_BYTES + 1);
    over.set(header);
    const res = await upload(app, over);
    expect(res.statusCode).toBe(413);
    expect(res.json()).toEqual({ error: 'image_too_large' });
  });

  it('needs a manager or mobile device token (401 without, 403 for register and static tokens)', async () => {
    const { app } = await seeded(await newRepo(), {
      tokens: new DeviceTokens({ tokStatic: { storeId: 'S', deviceId: 'ST' } }),
    });
    expect((await upload(app, tinyPng(), 'image/png', null)).statusCode).toBe(401);
    expect((await upload(app, tinyPng(), 'image/png', 'wrong')).statusCode).toBe(401);
    for (const t of ['tokRegister', 'tokStatic'])
      expect((await upload(app, tinyPng(), 'image/png', t)).statusCode, t).toBe(403);
    expect((await upload(app, tinyPng(), 'image/png', 'tokManager')).statusCode).toBe(201);
    expect((await upload(app, tinyPng(7, 7), 'image/png', 'tokMobile')).statusCode).toBe(201);
  });

  it('accepts a product.photo_set event pushed by a mobile device and shows it in the storefront', async () => {
    const { push, get } = await seeded(await newRepo());
    expect((await push('tokManager', 'A', await chainOf('A', vector.events))).statusCode).toBe(200);
    const pid = (vector.expected as unknown as { products: { id: string }[] }).products[0]!.id;
    const img = '33333333-3333-4333-8333-333333333333';
    const photo = {
      id: 'photo-1',
      type: 'product.photo_set',
      at: '2030-01-01T00:00:00.000Z',
      payload: { productId: pid, imageId: img },
    };
    const res = await push('tokMobile', 'M', await chainOf('M', [photo]));
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ accepted: 1 });
    const sf = (await get()).json() as { products: { id: string; imageId?: string }[] };
    expect(sf.products.find((p) => p.id === pid)?.imageId).toBe(img);
  });

  it('a pushed settings event with the removal marker after a photo removes it; without it the photo stays', async () => {
    const { push, get } = await seeded(await newRepo());
    const pid = (vector.expected as unknown as { products: { id: string }[] }).products[0]!.id;
    const img = '44444444-4444-4444-8444-444444444444';
    const photo = {
      id: 'photo-rm',
      type: 'product.photo_set',
      at: '2030-01-01T00:00:00.000Z',
      payload: { productId: pid, imageId: img },
    };
    expect((await push('tokMobile', 'M', await chainOf('M', [photo]))).statusCode).toBe(200);
    const base = await chainOf('A', vector.events);
    expect((await push('tokManager', 'A', base)).statusCode).toBe(200);
    const find = async () =>
      ((await get()).json() as { products: { id: string; imageId?: string }[] }).products.find(
        (p) => p.id === pid,
      );
    expect((await find())?.imageId).toBe(img);
    // The manager's later settings event without image and marker leaves the photo alone.
    const plain = {
      id: 'settings-plain',
      type: 'storefront.product_set',
      at: '2030-01-02T00:00:00.000Z',
      payload: { settings: { productId: pid, published: true } },
    };
    expect(
      (await push('tokManager', 'A', await chainOf('A', [...vector.events, plain]))).statusCode,
    ).toBe(200);
    expect((await find())?.imageId).toBe(img);
    // A later settings event with the explicit marker removes it.
    const removal = {
      id: 'settings-rm',
      type: 'storefront.product_set',
      at: '2030-01-03T00:00:00.000Z',
      payload: { settings: { productId: pid, published: true, imageRemoved: true } },
    };
    const all = await chainOf('A', [...vector.events, plain, removal]);
    expect((await push('tokManager', 'A', all)).statusCode).toBe(200);
    const after = await find();
    expect(after).toBeDefined();
    expect(after?.imageId).toBeUndefined();
  });

  it('refuses a malformed product.photo_set event', async () => {
    const { push } = await seeded(await newRepo());
    const bad = {
      id: 'photo-2',
      type: 'product.photo_set',
      at: '2030-01-01T00:00:00.000Z',
      payload: { productId: 'p' },
    };
    expect((await push('tokMobile', 'M', await chainOf('M', [bad]))).statusCode).not.toBe(200);
  });

  it('rejects before reading the body when unauthenticated, even for a wrong type', async () => {
    const { app } = await seeded(await newRepo());
    expect((await upload(app, 'x', 'application/json', null)).statusCode).toBe(401);
  });

  it('limits uploads per device and window (429), then lets them through again', async () => {
    const { app, tick } = await seeded(await newRepo());
    for (let i = 0; i < IMAGE_UPLOADS_PER_WINDOW; i++)
      expect((await upload(app, tinyPng(i + 1, 1))).statusCode).toBe(201);
    const blocked = await upload(app, tinyPng(99, 99));
    expect(blocked.statusCode).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    tick(IMAGE_UPLOAD_WINDOW_MS + 1);
    expect((await upload(app, tinyPng(99, 99))).statusCode).toBe(201);
  });

  it('keeps images across a server restart (stored in the repository)', async () => {
    const repo = await newRepo();
    const one = await seeded(repo);
    const id = ((await upload(one.app, tinyPng())).json() as { imageId: string }).imageId;
    const two = await seeded(repo);
    expect((await two.get(`/v1/public/images/${id}`)).statusCode).toBe(200);
  });
});

describeRepos('image storage contract', () => {
  const rec = (id: string, sha: string) => ({
    id,
    sha256: sha,
    contentType: 'image/png' as const,
    bytes: Uint8Array.from([0x89, 0x50, 0, 1, 2, 255]),
    width: 3,
    height: 2,
    createdAt: 7,
    createdBy: 'A',
  });
  it('stores content once and finds it by id', async () => {
    const repo = await newRepo();
    const a = '11111111-1111-4111-8111-111111111111';
    const b = '22222222-2222-4222-8222-222222222222';
    expect(await repo.saveImage(rec(a, 'a'.repeat(64)))).toEqual({ id: a, created: true });
    expect(await repo.saveImage(rec(b, 'a'.repeat(64)))).toEqual({ id: a, created: false });
    expect(await repo.findImage(b)).toBeUndefined();
    expect(await repo.findImage(a)).toEqual(rec(a, 'a'.repeat(64)));
    expect(await repo.storeIds()).toEqual([]);
  });
});

describe.skipIf(!TEST_DATABASE_URL)('storefront_images is append-only [postgres]', () => {
  it('refuses UPDATE, DELETE and TRUNCATE (invariant 10)', async () => {
    const repo = await newPostgresRepository();
    await repo.saveImage({
      id: '11111111-1111-4111-8111-111111111111',
      sha256: 'c'.repeat(64),
      contentType: 'image/png',
      bytes: Uint8Array.from([1]),
      width: null,
      height: null,
      createdAt: 1,
      createdBy: 'A',
    });
    for (const sql of [
      "UPDATE storefront_images SET content_type = 'image/webp'",
      'DELETE FROM storefront_images',
      'TRUNCATE storefront_images',
    ])
      await expect(repo.rawPool.query(sql)).rejects.toThrow(/append-only/);
    await expect(
      repo.rawPool.query(
        `INSERT INTO storefront_images VALUES (gen_random_uuid(), $1, 'image/gif', '\\x01', 1, 1, 1, 'A')`,
        ['d'.repeat(64)],
      ),
    ).rejects.toThrow();
  });
});
