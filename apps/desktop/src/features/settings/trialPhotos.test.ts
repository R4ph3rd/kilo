import type { StorefrontProductRow } from '@kilo/db';
import { describe, expect, it, vi } from 'vitest';
import {
  bundledPhotoKeys,
  photoJobs,
  retryAfterMs,
  runPhotoUpload,
  trialPhotoKeysByName,
  type PhotoJob,
} from './trialPhotos';

const row = (id: string, name: string, extra: Record<string, unknown> = {}): StorefrontProductRow =>
  ({
    productId: id,
    name,
    category: 'fruits',
    settings: { published: true, ...extra },
  }) as unknown as StorefrontProductRow;

const jobs = (...p: [string, string][]): PhotoJob[] =>
  p.map(([id, key]) => ({ row: row(id, id, { description: 'd', sortRank: 3 }), key }));

const res = (status: number, body: unknown = {}, retry?: string) => ({
  status,
  headers: { get: (h: string) => (h === 'retry-after' ? (retry ?? null) : null) },
  json: async () => body,
});
const blob = async () => new Blob(['x'], { type: 'image/webp' });

function rig(replies: ReturnType<typeof res>[]) {
  const fetch = vi.fn(async () => replies.shift() ?? res(201, { imageId: 'img-default' }));
  const save = vi.fn<(input: Record<string, unknown>) => Promise<object>>(async () => ({}));
  const sleep = vi.fn(async () => undefined);
  return { fetch, save, sleep };
}
const base = (r: ReturnType<typeof rig>) => ({
  kilo: { saveProductOnline: r.save } as never,
  base: 'https://s.test',
  token: 'tok',
  fetch: r.fetch as never,
  loadBlob: blob,
  sleep: r.sleep,
});

describe('photoJobs', () => {
  it('keeps published products with a key, a bundled file and no image', () => {
    const rows = [
      row('a', 'Abricots'),
      row('b', 'Pommes', { imageId: 'x' }),
      row('c', 'Lentilles'),
      row('d', 'Poires', { published: false }),
    ];
    const keys = new Map([
      ['Abricots', 'abricot'],
      ['Pommes', 'pomme'],
      ['Poires', 'poire'],
    ]);
    expect(photoJobs(rows, keys).map((j) => j.row.productId)).toEqual(['a']);
    expect(photoJobs(rows, keys, () => false)).toEqual([]);
  });
});

describe('fixtures', () => {
  it('every photo key of the greengrocer fixture is bundled; the bulk store has none', async () => {
    const keys = await trialPhotoKeysByName();
    expect(keys.size).toBeGreaterThan(50);
    const bundled = new Set(bundledPhotoKeys());
    for (const k of keys.values()) expect(bundled.has(k)).toBe(true);
  });
});

describe('retryAfterMs', () => {
  it('reads seconds, dates and falls back', () => {
    expect(retryAfterMs('7')).toBe(7000);
    expect(retryAfterMs('Thu, 01 Jan 2026 00:00:10 GMT', Date.parse('2026-01-01T00:00:00Z'))).toBe(
      10_000,
    );
    expect(retryAfterMs(null)).toBe(60_000);
    expect(retryAfterMs('nope')).toBe(60_000);
  });
});

describe('runPhotoUpload', () => {
  it('uploads each key once, writes imageId and keeps the other settings', async () => {
    const r = rig([res(201, { imageId: 'img-1' }), res(201, { imageId: 'img-2' })]);
    const out = await runPhotoUpload({
      ...base(r),
      jobs: jobs(['p1', 'k1'], ['p2', 'k1'], ['p3', 'k2']),
    });
    expect(r.fetch).toHaveBeenCalledTimes(2);
    expect(out).toMatchObject({ sent: 3, failed: 0, total: 3, cancelled: false });
    expect(r.save).toHaveBeenCalledWith({
      productId: 'p2',
      published: true,
      description: 'd',
      sortRank: 3,
      imageId: 'img-1',
    });
    expect(r.save.mock.calls[2]![0]).toMatchObject({ productId: 'p3', imageId: 'img-2' });
    // throttled: one pause between the two real uploads, none for the shared key
    expect(r.sleep).toHaveBeenCalledTimes(1);
    expect(r.sleep).toHaveBeenCalledWith(2000);
  });

  it('waits Retry-After on 429 and retries', async () => {
    const r = rig([res(429, {}, '9'), res(201, { imageId: 'img-1' })]);
    const out = await runPhotoUpload({ ...base(r), jobs: jobs(['p1', 'k1']) });
    expect(r.sleep).toHaveBeenCalledWith(9000);
    expect(out.sent).toBe(1);
  });

  it('gives up on a key after repeated 429s and goes on', async () => {
    const r = rig(Array.from({ length: 10 }, () => res(429, {}, '1')));
    const out = await runPhotoUpload({ ...base(r), jobs: jobs(['p1', 'k1'], ['p2', 'k1']) });
    expect(out).toMatchObject({ sent: 0, failed: 2 });
    expect(r.save).not.toHaveBeenCalled();
  });

  it('stops when the server is unreachable, unpaired or refuses the device', async () => {
    const down = rig([]);
    down.fetch.mockRejectedValue(new Error('down'));
    expect(await runPhotoUpload({ ...base(down), jobs: jobs(['p1', 'k1']) })).toMatchObject({
      stopped: 'offline',
      sent: 0,
    });
    const r = rig([res(403)]);
    expect(await runPhotoUpload({ ...base(r), jobs: jobs(['p1', 'k1']) })).toMatchObject({
      stopped: 'forbidden',
    });
    const u = rig([]);
    expect(
      await runPhotoUpload({ ...base(u), base: null, jobs: jobs(['p1', 'k1']) }),
    ).toMatchObject({ stopped: 'unpaired' });
    expect(u.save).not.toHaveBeenCalled();
  });

  it('counts a refused file as failed and continues with the next key', async () => {
    const r = rig([res(415), res(201, { imageId: 'img-2' })]);
    const out = await runPhotoUpload({ ...base(r), jobs: jobs(['p1', 'k1'], ['p2', 'k2']) });
    expect(out).toMatchObject({ sent: 1, failed: 1 });
  });

  it('counts a failed write and a missing bundled file as failed', async () => {
    const r = rig([]);
    r.save.mockRejectedValueOnce(new Error('db'));
    const out = await runPhotoUpload({
      ...base(r),
      loadBlob: async (k) => {
        if (k === 'gone') throw new Error('missing');
        return blob();
      },
      jobs: jobs(['p1', 'k1'], ['p2', 'gone']),
    });
    expect(out).toMatchObject({ sent: 0, failed: 2 });
  });

  it('is cancellable and reports progress; a rerun only gets the remaining jobs', async () => {
    const r = rig([]);
    const ctl = new AbortController();
    const seen: number[] = [];
    const all = jobs(['p1', 'k1'], ['p2', 'k2'], ['p3', 'k3']);
    const out = await runPhotoUpload({
      ...base(r),
      jobs: all,
      signal: ctl.signal,
      onProgress: (d) => {
        seen.push(d);
        if (d === 1) ctl.abort();
      },
    });
    expect(out).toMatchObject({ cancelled: true, sent: 1 });
    expect(seen).toEqual([0, 1]);
    // resume: the first product now has an image, so photoJobs leaves it out
    const rows = all.map((j, i) => (i === 0 ? row('p1', 'p1', { imageId: 'img' }) : j.row));
    const keys = new Map(all.map((j) => [j.row.name, j.key]));
    expect(photoJobs(rows, keys).map((j) => j.row.productId)).toEqual(['p2', 'p3']);
  });
});
