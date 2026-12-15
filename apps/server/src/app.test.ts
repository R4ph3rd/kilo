import { expect, it } from 'vitest';
import { GENESIS_HASH, hashEvent, type KiloEvent, type UnhashedEvent } from '@kilo/core';
import { buildApp } from './app';
import { DeviceTokens } from './auth';
import { describeRepos, newRepo } from './test-support';

const tokens = () =>
  new DeviceTokens({
    tokA: { storeId: 'S', deviceId: 'A' },
    tokB: { storeId: 'S', deviceId: 'B' },
    tokOther: { storeId: 'T', deviceId: 'Z' },
  });

async function chain(
  deviceId: string,
  n: number,
  opts: { storeId?: string; from?: number; prev?: string; tag?: string } = {},
): Promise<KiloEvent[]> {
  const out: KiloEvent[] = [];
  let prevHash = opts.prev ?? GENESIS_HASH;
  for (let seq = opts.from ?? 1; seq < (opts.from ?? 1) + n; seq++) {
    const unhashed = {
      id: `${deviceId}-${opts.tag ?? ''}${seq}`,
      storeId: opts.storeId ?? 'S',
      deviceId,
      seq,
      at: '2026-01-05T09:00:00.000Z',
      actor: 'u1',
      type: 'settings.changed',
      payload: { key: 'k', value: seq },
    } as UnhashedEvent;
    const hash = await hashEvent(prevHash, unhashed);
    out.push({ ...unhashed, prevHash, hash } as KiloEvent);
    prevHash = hash;
  }
  return out;
}

const auth = (t: string) => ({ authorization: `Bearer ${t}` });
const push = (app: ReturnType<typeof buildApp>, t: string, deviceId: string, events: unknown[]) =>
  app.inject({
    method: 'POST',
    url: '/v1/stores/S/events',
    headers: auth(t),
    payload: { deviceId, events },
  });

describeRepos('GET /health', () => {
  it('returns ok without auth', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });
});

describeRepos('auth', () => {
  it('401 without or with a wrong token', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    for (const headers of [{}, auth('nope'), { authorization: 'Basic tokA' }]) {
      const res = await app.inject({ method: 'GET', url: '/v1/stores/S/events', headers });
      expect(res.statusCode).toBe(401);
    }
    const res = await app.inject({ method: 'POST', url: '/v1/stores/S/events', payload: {} });
    expect(res.statusCode).toBe(401);
  });

  it('403 for another store, and for pushing as another device', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const other = await app.inject({
      method: 'GET',
      url: '/v1/stores/S/events',
      headers: auth('tokOther'),
    });
    expect(other.statusCode).toBe(403);
    const res = await push(app, 'tokA', 'B', await chain('B', 1));
    expect(res.statusCode).toBe(403);
    const verify = await app.inject({
      method: 'GET',
      url: '/v1/stores/T/verify',
      headers: auth('tokA'),
    });
    expect(verify.statusCode).toBe(403);
  });

  it('rejects events whose deviceId is not the authenticated device', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const res = await push(app, 'tokA', 'A', await chain('B', 1));
    expect(res.statusCode).toBe(400);
  });

  it('parses KILO_DEVICE_TOKENS', () => {
    const t = DeviceTokens.fromEnv('{"x":{"storeId":"S","deviceId":"A"}}');
    expect(t.lookup('x')).toEqual({ storeId: 'S', deviceId: 'A' });
    expect(t.lookup('y')).toBeUndefined();
    expect(() => DeviceTokens.fromEnv('[]')).toThrow();
    expect(() => DeviceTokens.fromEnv('{"x":{}}')).toThrow();
  });
});

describeRepos('POST events', () => {
  it('accepts, then treats a replay as duplicates', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const events = await chain('A', 5);
    const first = await push(app, 'tokA', 'A', events);
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ accepted: 5, duplicates: 0, cursor: 5 });
    const again = await push(app, 'tokA', 'A', events);
    expect(again.json()).toEqual({ accepted: 0, duplicates: 5, cursor: 5 });
  });

  it('accepts a gap that is filled later, in any order', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const events = await chain('A', 6);
    expect((await push(app, 'tokA', 'A', [events[4]!, events[5]!])).json().accepted).toBe(2);
    let report = (
      await app.inject({ method: 'GET', url: '/v1/stores/S/verify', headers: auth('tokA') })
    ).json();
    expect(report.ok).toBe(true);
    expect(report.devices[0].gaps).toEqual([{ from: 1, to: 4 }]);
    expect((await push(app, 'tokA', 'A', [events[2]!, events[3]!])).json().accepted).toBe(2);
    expect((await push(app, 'tokA', 'A', [events[0]!, events[1]!])).json().accepted).toBe(2);
    report = (
      await app.inject({ method: 'GET', url: '/v1/stores/S/verify', headers: auth('tokA') })
    ).json();
    expect(report.devices[0]).toMatchObject({ ok: true, count: 6, maxSeq: 6, gaps: [] });
  });

  it('409 on a fork, naming the seq, and stores nothing from the batch', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    await push(app, 'tokA', 'A', await chain('A', 3));
    const fork = await chain('A', 2, {
      from: 3,
      prev: (await chain('A', 2))[1]!.hash,
      tag: 'fork',
    });
    const extra = await chain('A', 1, { from: 4, prev: fork[0]!.hash, tag: 'fork' });
    const res = await push(app, 'tokA', 'A', [...fork, ...extra]);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: 'chain_conflict', seq: 3 });
    const pulled = await app.inject({
      method: 'GET',
      url: '/v1/stores/S/events',
      headers: auth('tokA'),
    });
    expect(pulled.json().events).toHaveLength(3);
  });

  it('409 when a late event contradicts its stored neighbour', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const good = await chain('A', 3);
    await push(app, 'tokA', 'A', [good[2]!]);
    const alt = await chain('A', 2, { tag: 'alt' });
    const res = await push(app, 'tokA', 'A', [alt[1]!]);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ seq: 2 });
    expect((await push(app, 'tokA', 'A', [good[1]!])).statusCode).toBe(200);
  });

  it('400 on tampered, malformed or foreign events, and on bad bodies', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const [e] = await chain('A', 1);
    const tampered = { ...e!, payload: { key: 'k', value: 999 } };
    expect((await push(app, 'tokA', 'A', [tampered])).statusCode).toBe(400);
    expect((await push(app, 'tokA', 'A', [{ nope: 1 }])).statusCode).toBe(400);
    expect((await push(app, 'tokA', 'A', ['x'])).statusCode).toBe(400);
    expect((await push(app, 'tokA', 'A', [{ ...e!, storeId: 'T' }])).statusCode).toBe(400);
    expect((await push(app, 'tokA', 'A', [{ ...e!, type: 'bogus' }])).statusCode).toBe(400);
    const badGenesis = (await chain('A', 1, { prev: 'f'.repeat(64) }))[0]!;
    expect((await push(app, 'tokA', 'A', [badGenesis])).statusCode).toBe(400);
    const noEvents = await app.inject({
      method: 'POST',
      url: '/v1/stores/S/events',
      headers: auth('tokA'),
      payload: { deviceId: 'A' },
    });
    expect(noEvents.statusCode).toBe(400);
  });

  it('refuses the same id with different content', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const [e] = await chain('A', 1);
    await push(app, 'tokA', 'A', [e!]);
    const other = (await chain('A', 1, { prev: 'a'.repeat(64) }))[0]!;
    expect((await push(app, 'tokA', 'A', [other])).statusCode).toBe(409);
  });

  it('413 above the 5 MB body limit', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/stores/S/events',
      headers: { ...auth('tokA'), 'content-type': 'application/json' },
      payload: JSON.stringify({ deviceId: 'A', events: [], pad: 'x'.repeat(5 * 1024 * 1024 + 10) }),
    });
    expect(res.statusCode).toBe(413);
  });

  it('refuses batches above the event cap', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    const res = await push(app, 'tokA', 'A', new Array(1001).fill(0));
    expect(res.statusCode).toBe(400);
  });
});

describeRepos('GET events', () => {
  it('pages by serverSeq across devices and isolates stores', async () => {
    const repo = await newRepo();
    const app = buildApp({ tokens: tokens(), repository: repo });
    await push(app, 'tokA', 'A', await chain('A', 3));
    await push(app, 'tokB', 'B', await chain('B', 3));
    const get = async (q: string) =>
      (
        await app.inject({ method: 'GET', url: `/v1/stores/S/events${q}`, headers: auth('tokA') })
      ).json();
    const p1 = await get('?limit=4');
    expect(p1.events).toHaveLength(4);
    expect(p1).toMatchObject({ cursor: 4, more: true });
    const p2 = await get(`?after=${p1.cursor}&limit=4`);
    expect(p2.events).toHaveLength(2);
    expect(p2).toMatchObject({ cursor: 6, more: false });
    const empty = await get('?after=6');
    expect(empty).toEqual({ events: [], cursor: 6, more: false });
    const other = await app.inject({
      method: 'GET',
      url: '/v1/stores/T/events',
      headers: auth('tokOther'),
    });
    expect(other.json().events).toEqual([]);
  });

  it('400 on invalid cursors', async () => {
    const app = buildApp({ tokens: tokens(), repository: await newRepo() });
    for (const q of ['?after=-1', '?after=x', '?limit=0', '?limit=1.5']) {
      const res = await app.inject({
        method: 'GET',
        url: `/v1/stores/S/events${q}`,
        headers: auth('tokA'),
      });
      expect(res.statusCode).toBe(400);
    }
  });
});

describeRepos('GET verify', () => {
  it('reports a broken chain stored by a faulty repository', async () => {
    const repo = await newRepo();
    const app = buildApp({ tokens: tokens(), repository: repo });
    const events = await chain('A', 3);
    const tampered = { ...events[1]!, payload: { key: 'k', value: 42 } } as KiloEvent;
    await repo.addAll('S', [events[0]!, tampered, events[2]!]);
    const report = (
      await app.inject({ method: 'GET', url: '/v1/stores/S/verify', headers: auth('tokA') })
    ).json();
    expect(report.ok).toBe(false);
    expect(report.devices[0].error).toMatchObject({ seq: 2, reason: 'hash mismatch' });
  });
});
