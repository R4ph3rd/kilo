import {
  GENESIS_HASH,
  SERVER_DEVICE_ID,
  basketImageInput,
  buildImagePrompt,
  hashEvent,
  imagePromptHash,
  imageSourceHash,
  productImageInput,
  storefrontSourceFrom,
  type AiImagesStatus,
  type KiloEvent,
  type Storefront,
  type UnhashedEvent,
} from '@kilo/core';
import { cp, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeImageProvider, fakePng } from './ai/fake';
import { ProviderError } from './ai/provider';
import { secretBox } from './ai/secret';
import { parisDay } from './ai/service';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { detectImage } from './image-meta';
import { MIGRATIONS_DIR, runMigrations } from './migrate';
import { sha256Hex } from './pairing';
import type { ServerEventRepository } from './repository';
import { tinyPng } from './test-images';
import {
  TEST_DATABASE_URL,
  describeRepos,
  makeChain,
  newPostgresRepository,
  newRepo,
} from './test-support';
import { verifyDeviceChain } from './verify';

const KEY = 'AIzaSyTEST-super-secret-key-0123456789';
const SECRET = 'server-secret-for-tests-only';
/** 2026-03-10 10:00 in Paris. */
const START = Date.parse('2026-03-10T09:00:00.000Z');
const BASE = '/v1/stores/S/ai-images';

const apps: ReturnType<typeof buildApp>[] = [];
const repos: ServerEventRepository[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
  // Free the PostgreSQL connections at once: other test files share the server.
  await Promise.all(repos.splice(0).map((r) => (r as { close?: () => Promise<void> }).close?.()));
});

const product = (id: string, name = `Produit ${id}`) => ({
  type: 'product.created',
  payload: {
    product: {
      id,
      name,
      category: 'Fruits secs',
      saleUnit: 'kg',
      vatBps: 550,
      kind: 'bulk',
      gtins: [],
      allergens: [],
      dlcKind: 'none',
    },
  },
});
const published = (productId: string, value = true, extra: Record<string, unknown> = {}) => ({
  type: 'storefront.product_set',
  payload: { settings: { productId, published: value, ...extra } },
});
const priced = (productId: string) => [
  {
    type: 'price.proposed',
    payload: {
      proposalId: `pr-${productId}`,
      productId,
      unitPriceMicros: 10_000_000,
      priceTtcMicros: 10_000_000,
      costMicros: 5_000_000,
      origin: 'manual',
    },
  },
  {
    type: 'price.validated',
    payload: {
      proposalId: `pr-${productId}`,
      snapshotId: `sn-${productId}`,
      productId,
      validFrom: '2026-01-01T00:00:00.000Z',
    },
  },
];
const basket = (id: string, items: [string, number][]) => ({
  type: 'storefront.offer_set',
  payload: {
    offer: {
      id,
      kind: 'basket',
      title: 'Panier',
      description: '',
      validFrom: '2026-01-01T00:00:00.000Z',
      validTo: '2027-01-01T00:00:00.000Z',
      items: items.map(([productId, quantity]) => ({ productId, quantity })),
      priceTtcMicros: 9_000_000,
    },
  },
});

type Draft = { type: string; payload: unknown };

async function setup(opts: { repo?: ServerEventRepository; secret?: string; log?: string[] } = {}) {
  const repo = opts.repo ?? (await newRepo());
  repos.push(repo);
  const provider = fakeImageProvider();
  const waits: number[] = [];
  let clock = START;
  const app = buildApp({
    repository: repo,
    tokens: new DeviceTokens({ tokStatic: { storeId: 'S', deviceId: 'Z' } }),
    now: () => clock,
    storeDir: null,
    ai: {
      providers: [provider],
      secret: opts.secret ?? SECRET,
      sleep: async (ms) => void waits.push(ms),
    },
    ...(opts.log
      ? { logger: { level: 'trace', stream: { write: (l: string) => void opts.log!.push(l) } } }
      : {}),
  });
  apps.push(app);
  for (const [token, deviceId, role, storeId] of [
    ['tokManager', 'A', 'manager', 'S'],
    ['tokRegister', 'B', 'register', 'S'],
    ['tokMobile', 'M', 'mobile', 'S'],
    ['tokOther', 'O', 'manager', 'T'],
  ] as const)
    await repo.saveToken({ tokenHash: sha256Hex(token), storeId, deviceId, role, createdAt: 0 });

  const chains = new Map<string, { seq: number; hash: string }>();
  async function chain(deviceId: string, drafts: Draft[]): Promise<KiloEvent[]> {
    const head = chains.get(deviceId) ?? { seq: 0, hash: GENESIS_HASH };
    const out: KiloEvent[] = [];
    for (const d of drafts) {
      const seq = head.seq + 1;
      const unhashed = {
        id: `${deviceId}-${seq}`,
        storeId: 'S',
        deviceId,
        seq,
        at: new Date(clock - 60_000 + seq).toISOString(),
        actor: 'u1',
        ...d,
      } as UnhashedEvent;
      const hash = await hashEvent(head.hash, unhashed);
      out.push({ ...unhashed, prevHash: head.hash, hash } as KiloEvent);
      head.seq = seq;
      head.hash = hash;
    }
    chains.set(deviceId, head);
    return out;
  }
  const send = (events: KiloEvent[], token = 'tokManager', deviceId = 'A') =>
    app.inject({
      method: 'POST',
      url: '/v1/stores/S/events',
      headers: { authorization: `Bearer ${token}` },
      payload: { deviceId, events },
    });
  const push = async (...drafts: Draft[]) => {
    const res = await send(await chain('A', drafts));
    expect(res.statusCode).toBe(200);
    await app.aiImages.idle();
    return res;
  };
  const call = async (
    method: 'GET' | 'PUT' | 'POST' | 'DELETE',
    path = '',
    body?: unknown,
    token: string | null = 'tokManager',
  ) => {
    const res = await app.inject({
      method,
      url: `${BASE}${path}`,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined
        ? {}
        : { payload: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
    await app.aiImages.idle();
    return res;
  };
  const status = async () => (await call('GET')).json() as AiImagesStatus;
  const enable = async (dailyCap = 50, model = 'fake-model') => {
    expect((await call('PUT', '/key', { apiKey: KEY })).statusCode).toBe(200);
    const res = await call('PUT', '/settings', {
      enabled: true,
      provider: 'fake',
      model,
      dailyCap,
    });
    expect(res.statusCode).toBe(200);
  };
  const storefront = async () =>
    (await app.inject({ method: 'GET', url: '/v1/public/storefront' })).json() as Storefront;
  const events = async () => [...(await repo.byDevice('S')).values()].flat();
  const serverEvents = () => repo.deviceEvents('S', SERVER_DEVICE_ID);
  return {
    app,
    repo,
    provider,
    waits,
    chain,
    send,
    push,
    call,
    status,
    enable,
    storefront,
    events,
    serverEvents,
    setClock: (ms: number) => (clock = ms),
  };
}

describeRepos('AI image routes: access, settings and key', () => {
  it('are manager only, for their own store', async () => {
    const t = await setup();
    const routes = [
      ['GET', ''],
      ['PUT', '/settings'],
      ['PUT', '/key'],
      ['DELETE', '/key'],
      ['POST', '/key/test'],
      ['POST', '/generate'],
    ] as const;
    for (const [method, path] of routes) {
      expect((await t.call(method, path, undefined, null)).statusCode).toBe(401);
      for (const token of ['tokRegister', 'tokMobile', 'tokStatic', 'tokOther']) {
        expect((await t.call(method, path, undefined, token)).statusCode).toBe(403);
      }
    }
    expect(await t.serverEvents()).toEqual([]);
  });

  it('writes the settings event itself, once per change, and refuses unknown fields', async () => {
    const t = await setup();
    expect((await t.status()).settings).toEqual({
      enabled: false,
      provider: 'gemini',
      model: 'gemini-2.5-flash-image',
      dailyCap: 50,
    });
    const settings = { enabled: true, provider: 'fake', model: 'm1', dailyCap: 7 };
    expect((await t.call('PUT', '/settings', settings)).json()).toEqual(settings);
    await t.call('PUT', '/settings', settings);
    await t.call('PUT', '/settings', { ...settings, dailyCap: 8 });
    const events = await t.serverEvents();
    expect(events.map((e) => [e.seq, e.type, e.deviceId])).toEqual([
      [1, 'storefront.ai_settings_set', SERVER_DEVICE_ID],
      [2, 'storefront.ai_settings_set', SERVER_DEVICE_ID],
    ]);
    expect((await verifyDeviceChain(SERVER_DEVICE_ID, events)).ok).toBe(true);
    expect((await t.status()).settings.dailyCap).toBe(8);
    for (const bad of [
      { ...settings, apiKey: KEY },
      { ...settings, provider: 'nobody' },
      { ...settings, dailyCap: 1001 },
      { ...settings, model: KEY },
    ]) {
      expect((await t.call('PUT', '/settings', bad)).statusCode).toBeGreaterThanOrEqual(400);
    }
    expect(await t.serverEvents()).toHaveLength(2);
  });

  it('saves, tests and removes the key, never storing it in clear or returning it', async () => {
    const log: string[] = [];
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation((...a) => void log.push(a.join(' '))),
    );
    const t = await setup({ log });
    const answers: string[] = [];
    const keep = async (...args: Parameters<typeof t.call>) => {
      const res = await t.call(...args);
      answers.push(res.body);
      return res;
    };

    expect((await keep('POST', '/key/test')).json()).toEqual({ error: 'no_key' });
    expect((await keep('PUT', '/key', { apiKey: KEY })).json()).toEqual({ keySaved: true });
    const sealed = await t.repo.getAiKey('S');
    expect(sealed).toMatch(/^v1\./);
    expect(sealed).not.toContain(KEY);
    expect((await keep('GET')).json().keySaved).toBe(true);
    await t.enable();
    t.provider.validKey = KEY;
    expect((await keep('POST', '/key/test')).json()).toEqual({ ok: true });
    t.provider.validKey = 'another';
    expect((await keep('POST', '/key/test')).json()).toEqual({ ok: false, error: 'auth' });

    // Refused inputs holding the key: a JSON parse error quotes the body.
    for (const [path, body] of [
      ['/key', `{"apiKey": "${KEY}`],
      ['/key', `${KEY}`],
      ['/key', { apiKey: `${KEY} with spaces` }],
      ['/settings', `{"model": ${KEY}}`],
      ['/key', { apiKey: KEY, pad: 'x'.repeat(5000) }],
    ] as const) {
      const res = await keep('PUT', path, body);
      expect(res.statusCode).toBeGreaterThanOrEqual(400);
    }
    // A generation that fails and one that works, so that job logs exist too.
    await t.push(product('p1'));
    t.provider.failures.push(new ProviderError('rejected', 400));
    await t.push(published('p1'));
    delete t.provider.validKey;
    await keep('POST', '/generate', { target: 'product', id: 'p1' });
    expect(t.provider.calls.map((c) => c.apiKey)).toEqual([KEY, KEY]);

    const everything = [
      ...log,
      ...answers,
      JSON.stringify(await t.events()),
      JSON.stringify(await keep('GET').then((r) => r.json())),
    ].join('\n');
    expect(log.join('')).toContain('ai image generation failed');
    expect(log.join('')).toContain('incoming request');
    expect(everything).not.toContain(KEY);
    expect(everything).not.toContain(KEY.slice(0, 12));

    expect((await t.call('DELETE', '/key')).json()).toEqual({ keySaved: false });
    expect(await t.repo.getAiKey('S')).toBeUndefined();
    expect((await t.call('POST', '/generate', { target: 'product', id: 'p1' })).json()).toEqual({
      error: 'no_key',
    });
    spies.forEach((s) => s.mockRestore());
  });

  it('refuses to save a key without a server secret, with a clear error', async () => {
    for (const secret of ['', 'too short']) {
      const t = await setup({ secret });
      const res = await t.call('PUT', '/key', { apiKey: KEY });
      expect(res.statusCode).toBe(503);
      expect(res.json().error).toBe('secret_unset');
      expect(res.json().reason).toContain('KILO_SECRET_KEY');
      expect(await t.repo.getAiKey('S')).toBeUndefined();
      expect((await t.status()).secretConfigured).toBe(false);
    }
  });

  it('reports a key sealed under another secret as unreadable', async () => {
    const t = await setup();
    await t.enable();
    await t.repo.saveAiKey('S', secretBox('a-completely-different-secret')!.seal(KEY, 'S'), 0, 'A');
    expect((await t.call('POST', '/key/test')).json()).toEqual({ error: 'key_unreadable' });
  });
});

describeRepos('AI image events are written by the server only (P2)', () => {
  const generated = {
    targetId: 'p1',
    imageId: 'img',
    provider: 'fake',
    model: 'm',
    promptHash: 'a'.repeat(64),
    sourceHash: 'b'.repeat(64),
  };

  it.each([
    ['product.image_generated', generated],
    ['offer.image_generated', generated],
    ['storefront.ai_settings_set', { enabled: true, provider: 'fake', model: 'm', dailyCap: 1 }],
  ])('refuses a pushed %s, and the whole batch with it', async (type, payload) => {
    const t = await setup();
    const res = await t.send(await t.chain('A', [product('p1'), { type, payload }]));
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: 'invalid_event', index: 1 });
    expect(res.json().reason).toContain('server only');
    expect(await t.repo.head('S')).toBe(0);
  });

  it('reserves the server device id', async () => {
    const t = await setup();
    await t.repo.saveToken({
      tokenHash: sha256Hex('tokFake'),
      storeId: 'S',
      deviceId: SERVER_DEVICE_ID,
      role: 'manager',
      createdAt: 0,
    });
    const res = await t.send(
      await t.chain(SERVER_DEVICE_ID, [product('p1')]),
      'tokFake',
      SERVER_DEVICE_ID,
    );
    expect(res.json()).toMatchObject({ error: 'invalid_event', reason: 'reserved device id' });
    const code = await t.app.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      headers: { authorization: 'Bearer adm' },
      payload: { storeId: 'S', deviceId: SERVER_DEVICE_ID },
    });
    expect(code.statusCode).not.toBe(200);
  });
});

describeRepos('AI image generation', () => {
  it('generates on publish: stored image, server event, public storefront', async () => {
    const t = await setup();
    await t.enable();
    await t.push(product('p1', 'Amandes'), ...priced('p1'), published('p1'));
    expect(t.provider.calls).toHaveLength(1);
    expect(t.provider.calls[0]).toMatchObject({ model: 'fake-model', apiKey: KEY });

    const all = await t.events();
    const input = productImageInput(storefrontSourceFrom(all), 'p1')!;
    expect(t.provider.calls[0]!.prompt).toBe(buildImagePrompt(input));
    const event = (await t.serverEvents()).at(-1)!;
    expect(event.type).toBe('product.image_generated');
    expect(event.payload).toMatchObject({
      targetId: 'p1',
      provider: 'fake',
      model: 'fake-model',
      sourceHash: await imageSourceHash(input),
      promptHash: await imagePromptHash(buildImagePrompt(input)),
    });
    const view = (await t.storefront()).products[0]!;
    expect(view).toMatchObject({ imageGenerated: true });
    const image = await t.app.inject({ url: `/v1/public/images/${view.imageId}` });
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.rawPayload).toEqual(Buffer.from(fakePng(buildImagePrompt(input))));
    expect((await t.status()).usedToday).toBe(1);

    // Devices pull the server chain, and the audit has nothing to say about it.
    const pulled = await t.app.inject({
      url: '/v1/stores/S/events?after=0',
      headers: { authorization: 'Bearer tokRegister' },
    });
    expect(pulled.json().events).toContainEqual(event);
    const audit = await t.app.inject({
      url: '/v1/stores/S/audit',
      headers: { authorization: 'Bearer tokManager' },
    });
    expect(
      audit.json().items.filter((i: { severity: string }) => i.severity === 'blocking'),
    ).toEqual([]);
  });

  it('never generates for an unpublished product, on publish or on request', async () => {
    const t = await setup();
    await t.enable();
    await t.push(product('p1'), published('p1', false), product('p2'));
    expect((await t.call('POST', '/generate', { all: 'missing' })).json()).toEqual({
      queued: 0,
      skippedForCap: 0,
    });
    const res = await t.call('POST', '/generate', { target: 'product', id: 'p1' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'not_published' });
    expect((await t.call('POST', '/generate', { target: 'product', id: 'nope' })).statusCode).toBe(
      404,
    );
    expect((await t.call('POST', '/generate', { target: 'sku' })).statusCode).toBe(400);
    expect(t.provider.calls).toHaveLength(0);
  });

  it('does nothing while AI images are off', async () => {
    const t = await setup();
    await t.call('PUT', '/key', { apiKey: KEY });
    await t.push(product('p1'), published('p1'));
    expect((await t.call('POST', '/generate', { all: 'missing' })).json()).toEqual({
      error: 'ai_disabled',
    });
    expect(t.provider.calls).toHaveLength(0);
  });

  it('is idempotent and order tolerant: duplicated, delayed and reordered pushes', async () => {
    const t = await setup();
    await t.enable();
    // The publication arrives before the product sheet, from another device's chain.
    const publish = await t.chain('A', [published('p1')]);
    const sheet = await t.chain('B', [product('p1')]);
    expect((await t.send(publish)).statusCode).toBe(200);
    await t.app.aiImages.idle();
    expect(t.provider.calls).toHaveLength(0);
    expect((await t.send(sheet, 'tokRegister', 'B')).statusCode).toBe(200);
    await t.app.aiImages.idle();
    expect(t.provider.calls).toHaveLength(1);
    await t.send(publish);
    await t.send(sheet, 'tokRegister', 'B');
    await t.push(published('p1', true, { description: 'Edited' }));
    expect(t.provider.calls).toHaveLength(1);
  });

  it('never replaces a personal image (decision 4)', async () => {
    const t = await setup();
    await t.push(product('p1'), ...priced('p1'), published('p1', true, { imageId: 'mine' }));
    await t.enable();
    expect((await t.call('POST', '/generate', { target: 'product', id: 'p1' })).json()).toEqual({
      error: 'has_personal_image',
    });
    await t.call('POST', '/generate', { all: 'missing' });
    expect(t.provider.calls).toHaveLength(0);
    // Removing the personal image of a published product generates one; a new photo wins again.
    await t.push(published('p1', true, { imageRemoved: true }));
    expect(t.provider.calls).toHaveLength(1);
    expect((await t.storefront()).products[0]!.imageGenerated).toBe(true);
    await t.push({ type: 'product.photo_set', payload: { productId: 'p1', imageId: 'photo' } });
    expect((await t.storefront()).products[0]).toMatchObject({ imageId: 'photo' });
    expect((await t.storefront()).products[0]!.imageGenerated).toBeUndefined();
  });

  it('retries 429, 5xx and network failures with exponential backoff', async () => {
    const t = await setup();
    await t.enable();
    t.provider.failures.push(
      new ProviderError('rate_limited', 429, 9000),
      new ProviderError('provider_error', 503),
      new ProviderError('provider_error'),
    );
    await t.push(product('p1'), published('p1'));
    expect(t.provider.calls).toHaveLength(4);
    expect(t.waits).toEqual([9000, 4000, 8000]);
    expect((await t.status()).jobs).toEqual([{ target: 'product', id: 'p1', state: 'done' }]);
    expect((await t.status()).usedToday).toBe(1);
  });

  it('gives up after four attempts, and does not retry a 4xx', async () => {
    const t = await setup();
    await t.enable();
    t.provider.failures.push(
      ...Array.from({ length: 4 }, () => new ProviderError('provider_error', 500)),
      new ProviderError('rejected', 400),
    );
    await t.push(product('p1'), published('p1'));
    expect(t.provider.calls).toHaveLength(4);
    await t.call('POST', '/generate', { target: 'product', id: 'p1' });
    expect(t.provider.calls).toHaveLength(5);
    expect((await t.status()).jobs).toEqual([
      { target: 'product', id: 'p1', state: 'failed', error: 'rejected' },
    ]);
    // A later edit does not loop on the failed product.
    await t.push(published('p1', true, { description: 'x' }));
    expect(t.provider.calls).toHaveLength(5);
  });

  it('stops the queue on a bad key instead of spending the cap', async () => {
    const t = await setup();
    await t.push(product('p1'), product('p2'), product('p3'));
    await t.push(published('p1'), published('p2'), published('p3'));
    await t.enable();
    t.provider.validKey = 'another';
    await t.call('POST', '/generate', { all: 'missing' });
    expect(t.provider.calls).toHaveLength(1);
    expect((await t.status()).jobs.map((j) => j.error)).toEqual(['auth', 'auth', 'auth']);
    expect((await t.status()).usedToday).toBe(1);
  });

  it('refuses an image that is not a storable picture', async () => {
    const t = await setup();
    await t.enable();
    t.provider.generate = async () => ({ bytes: new Uint8Array([1, 2, 3]), mimeType: 'image/png' });
    await t.push(product('p1'), published('p1'));
    expect((await t.status()).jobs[0]).toMatchObject({ state: 'failed', error: 'invalid_image' });
    expect((await t.serverEvents()).filter((e) => e.type === 'product.image_generated')).toEqual(
      [],
    );
  });

  it('counts the daily cap per Europe/Paris day and refuses when it is reached', async () => {
    const t = await setup();
    await t.push(product('p1'), product('p2'), product('p3'));
    await t.push(published('p1'), published('p2'), published('p3'));
    await t.enable(2);
    // 23:30 in Paris on 10 March.
    t.setClock(Date.parse('2026-03-10T22:30:00.000Z'));
    expect((await t.call('POST', '/generate', { all: 'missing' })).json()).toEqual({
      queued: 2,
      skippedForCap: 1,
    });
    const refused = await t.call('POST', '/generate', { target: 'product', id: 'p3' });
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toEqual({ error: 'daily_cap_reached' });
    expect((await t.call('POST', '/generate', { all: 'missing' })).statusCode).toBe(429);
    // Publishing over the cap makes no call either.
    await t.push(product('p4'), published('p4'));
    expect(t.provider.calls).toHaveLength(2);
    // 00:30 in Paris on 11 March, still 10 March in UTC: a new day.
    t.setClock(Date.parse('2026-03-10T23:30:00.000Z'));
    expect((await t.status()).usedToday).toBe(0);
    await t.call('POST', '/generate', { all: 'missing' });
    expect(t.provider.calls).toHaveLength(4);
  });

  it('hides a stale basket image until it is regenerated (décision provisoire P1)', async () => {
    const t = await setup();
    await t.push(product('p1', 'Amandes'), product('p2', 'Noix'), ...priced('p1'), ...priced('p2'));
    await t.push(published('p1'), published('p2'), basket('b1', [['p1', 500]]));
    await t.enable();
    await t.call('POST', '/generate', { all: 'missing' });
    expect(t.provider.calls).toHaveLength(3);
    const first = (await t.storefront()).offers[0]!;
    expect(first.imageGenerated).toBe(true);

    // Regeneration fails: the old image stays hidden, and later pushes do not retry in a loop.
    t.provider.failures.push(new ProviderError('rejected', 400));
    await t.push(basket('b1', [['p2', 500]]));
    expect(t.provider.calls).toHaveLength(4);
    let view = (await t.storefront()).offers[0]!;
    expect(view.imageId).toBeUndefined();
    expect(view.imageGenerated).toBeUndefined();
    expect((await t.status()).stale.offerIds).toEqual(['b1']);
    await t.push({ type: 'settings.changed', payload: { key: 'k', value: 1 } });
    expect(t.provider.calls).toHaveLength(4);

    await t.call('POST', '/generate', { all: 'missing' });
    view = (await t.storefront()).offers[0]!;
    expect(view.imageGenerated).toBe(true);
    expect(view.imageId).not.toBe(first.imageId);
    const source = storefrontSourceFrom(await t.events());
    expect(t.provider.calls.at(-1)!.prompt).toBe(buildImagePrompt(basketImageInput(source, 'b1')!));
    expect((await t.status()).stale.offerIds).toEqual([]);

    // A change of contents regenerates it without any request.
    await t.push(basket('b1', [['p2', 750]]));
    expect(t.provider.calls).toHaveLength(6);
    expect((await t.storefront()).offers[0]!.imageGenerated).toBe(true);
  });

  it('keeps a stale basket hidden without queuing when AI images are off', async () => {
    const t = await setup();
    await t.push(product('p1'), ...priced('p1'), published('p1'), basket('b1', [['p1', 500]]));
    await t.enable();
    await t.call('POST', '/generate', { target: 'offer', id: 'b1' });
    await t.call('PUT', '/settings', {
      enabled: false,
      provider: 'fake',
      model: 'fake-model',
      dailyCap: 50,
    });
    const calls = t.provider.calls.length;
    await t.push(basket('b1', [['p1', 900]]));
    expect((await t.storefront()).offers[0]!.imageId).toBeUndefined();
    expect(t.provider.calls).toHaveLength(calls);
  });
});

describe('secret box and helpers', () => {
  it('opens only with the same secret and store, untouched', () => {
    const box = secretBox(SECRET)!;
    const sealed = box.seal(KEY, 'S');
    expect(box.seal(KEY, 'S')).not.toBe(sealed);
    expect(box.open(sealed, 'S')).toBe(KEY);
    expect(box.open(sealed, 'T')).toBeUndefined();
    expect(secretBox('another-secret-1234')!.open(sealed, 'S')).toBeUndefined();
    const parts = sealed.split('.');
    parts[2] = Buffer.alloc(4).toString('base64url');
    expect(box.open(parts.join('.'), 'S')).toBeUndefined();
    expect(secretBox(undefined)).toBeUndefined();
  });

  it('computes the Paris day across summer time', () => {
    expect(parisDay(Date.parse('2026-07-01T22:30:00Z'))).toBe('2026-07-02');
    expect(parisDay(Date.parse('2026-01-01T22:30:00Z'))).toBe('2026-01-01');
  });

  it('fake provider output is a deterministic PNG', () => {
    expect(fakePng('a')).toEqual(fakePng('a'));
    expect(fakePng('a')).not.toEqual(fakePng('b'));
    expect(detectImage(fakePng('a'))).toEqual({ contentType: 'image/png', width: 8, height: 8 });
    expect(detectImage(tinyPng())).toBeDefined();
  });
});

describe.skipIf(!TEST_DATABASE_URL)('AI image tables [postgres]', () => {
  it('counts concurrent reservations exactly up to the cap, and is insert-only', async () => {
    const repo = await newPostgresRepository();
    const got = await Promise.all(
      Array.from({ length: 12 }, () => repo.reserveAiAttempt('S', '2026-03-10', 5, 1)),
    );
    expect(got.filter(Boolean)).toHaveLength(5);
    expect(await repo.countAiAttempts('S', '2026-03-10')).toBe(5);
    expect(await repo.reserveAiAttempt('S', '2026-03-10', 0, 1)).toBe(false);
    for (const sql of [
      'UPDATE ai_image_attempts SET n = 99',
      'DELETE FROM ai_image_attempts',
      'TRUNCATE ai_image_attempts',
    ]) {
      await expect(repo.rawPool.query(sql)).rejects.toThrow(/append-only/);
    }
  });
});

describe.skipIf(!TEST_DATABASE_URL)('migration 0008 on a database with data [postgres]', () => {
  it('only adds its tables and keeps the existing rows', async () => {
    const schema = `t_m8_${Date.now().toString(36)}`;
    const dir = await mkdtemp(join(tmpdir(), 'kilo-mig-'));
    const all = fileURLToPath(MIGRATIONS_DIR);
    for (const f of await readdir(all))
      if (!f.startsWith('0008')) await cp(join(all, f), join(dir, f));
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    await admin.query(`CREATE SCHEMA ${schema}`);
    const pool = new pg.Pool({
      connectionString: TEST_DATABASE_URL,
      options: `-c search_path=${schema}`,
    });
    try {
      await runMigrations(pool, dir);
      const [e] = await makeChain('A', 1);
      await pool.query(
        `INSERT INTO events (store_id, server_seq, event_id, device_id, seq, hash, prev_hash, event)
         VALUES ('S', 1, $1, 'A', 1, $2, $3, $4)`,
        [e!.id, e!.hash, e!.prevHash, JSON.stringify(e)],
      );
      expect((await runMigrations(pool)).applied).toEqual(['0008_ai_images.sql']);
      expect((await pool.query('SELECT event FROM events')).rows).toEqual([{ event: e }]);
      expect((await pool.query('SELECT 1 FROM ai_api_keys')).rows).toEqual([]);
    } finally {
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
