import { describe, expect, it, vi } from 'vitest';
import {
  fitWithin,
  JPEG_QUALITY,
  MAX_SIDE,
  MAX_UPLOAD_BYTES,
  WEBP_QUALITY,
  resizeImage,
  uploadImage,
  type CanvasLike,
  type ResizeEnv,
} from './imageUpload';

function stubEnv(
  width: number,
  height: number,
  blob: Blob | null = new Blob(['jpeg'], { type: 'image/jpeg' }),
  alpha = 255,
) {
  const draw = vi.fn();
  const toBlob = vi.fn((done: (b: Blob | null) => void) => done(blob));
  const created: { w: number; h: number }[] = [];
  const close = vi.fn();
  const env: ResizeEnv = {
    decode: async () => ({ width, height, source: { fake: true }, close }),
    createCanvas: (w, h) => {
      created.push({ w, h });
      return {
        width: w,
        height: h,
        getContext: () => ({
          drawImage: draw,
          getImageData: () => ({ data: [0, 0, 0, 255, 0, 0, 0, alpha] }),
        }),
        toBlob,
      } as unknown as CanvasLike;
    },
  };
  return { env, draw, toBlob, created, close };
}

describe('fitWithin', () => {
  it('keeps small pictures as they are', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(MAX_SIDE, 10)).toEqual({ width: MAX_SIDE, height: 10 });
  });
  it('fits the long side to 1200 and keeps the ratio, landscape and portrait', () => {
    expect(fitWithin(2400, 1600)).toEqual({ width: 1200, height: 800 });
    expect(fitWithin(1600, 2400)).toEqual({ width: 800, height: 1200 });
    expect(fitWithin(4000, 3)).toEqual({ width: 1200, height: 1 });
  });
  it('refuses empty sizes', () => {
    expect(fitWithin(0, 100)).toEqual({ width: 0, height: 0 });
  });
});

describe('resizeImage', () => {
  it('draws the picture at the fitted size and encodes JPEG at 0.85', async () => {
    const { env, draw, toBlob, created, close } = stubEnv(3000, 2000);
    const res = await resizeImage(new Blob(['x'], { type: 'image/png' }), env);
    expect(res.ok).toBe(true);
    expect(created).toEqual([{ w: 1200, h: 800 }]);
    expect(draw).toHaveBeenCalledWith({ fake: true }, 0, 0, 1200, 800);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', JPEG_QUALITY);
    expect(JPEG_QUALITY).toBe(0.85);
    expect(close).toHaveBeenCalled();
  });
  it.each(['image/png', 'image/webp'])(
    'keeps the alpha of a transparent %s and encodes WebP',
    async (type) => {
      const webp = new Blob(['webp'], { type: 'image/webp' });
      const { env, toBlob, created } = stubEnv(800, 600, webp, 0);
      const res = await resizeImage(new Blob(['x'], { type }), env);
      expect(res).toEqual({ ok: true, blob: webp });
      expect(created).toEqual([{ w: 800, h: 600 }]);
      expect(toBlob).toHaveBeenCalledTimes(1);
      expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', WEBP_QUALITY);
    },
  );
  it('treats a single half-transparent pixel as transparency', async () => {
    const { env, toBlob } = stubEnv(8, 8, undefined, 254);
    await resizeImage(new Blob(['x'], { type: 'image/png' }), env);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', WEBP_QUALITY);
  });
  it('keeps the PNG the browser answers when it cannot encode WebP', async () => {
    const png = new Blob(['png'], { type: 'image/png' });
    const { env } = stubEnv(800, 600, png, 0);
    expect(await resizeImage(new Blob(['x'], { type: 'image/png' }), env)).toEqual({
      ok: true,
      blob: png,
    });
  });
  it('encodes an opaque JPEG or WebP as JPEG', async () => {
    for (const type of ['image/jpeg', 'image/webp']) {
      const { env, toBlob } = stubEnv(800, 600);
      await resizeImage(new Blob(['x'], { type }), env);
      expect(toBlob).toHaveBeenCalledTimes(1);
      expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', JPEG_QUALITY);
    }
  });
  it('shrinks a transparent picture until it fits the server limit', async () => {
    const heavy = new Blob([new Uint8Array(MAX_UPLOAD_BYTES + 1)], { type: 'image/png' });
    const light = new Blob(['png'], { type: 'image/png' });
    const { env, toBlob, created } = stubEnv(2400, 2400, heavy, 0);
    toBlob
      .mockImplementationOnce((done) => done(heavy))
      .mockImplementationOnce((done) => done(light));
    expect(await resizeImage(new Blob(['x'], { type: 'image/png' }), env)).toEqual({
      ok: true,
      blob: light,
    });
    expect(created).toEqual([
      { w: 1200, h: 1200 },
      { w: 900, h: 900 },
    ]);
  });
  it('stops shrinking at a small size and leaves the refusal to the upload', async () => {
    const heavy = new Blob([new Uint8Array(MAX_UPLOAD_BYTES + 1)], { type: 'image/png' });
    const { env, created } = stubEnv(2400, 2400, heavy, 0);
    const res = await resizeImage(new Blob(['x'], { type: 'image/png' }), env);
    expect(res).toEqual({ ok: true, blob: heavy });
    expect(created.at(-1)!.w).toBeLessThanOrEqual(400);
  });
  it('refuses a file that is not an image', async () => {
    const { env } = stubEnv(10, 10);
    expect(await resizeImage(new Blob(['x'], { type: 'text/plain' }), env)).toEqual({
      ok: false,
      reason: 'unsupported',
    });
  });
  it('reports an undecodable image and an encoder failure', async () => {
    const broken: ResizeEnv = {
      ...stubEnv(1, 1).env,
      decode: async () => Promise.reject(new Error('bad')),
    };
    expect(await resizeImage(new Blob(['x'], { type: 'image/png' }), broken)).toEqual({
      ok: false,
      reason: 'unsupported',
    });
    const { env } = stubEnv(10, 10, null);
    expect(await resizeImage(new Blob(['x'], { type: 'image/png' }), env)).toEqual({
      ok: false,
      reason: 'failed',
    });
  });
});

describe('uploadImage', () => {
  const blob = new Blob(['jpeg'], { type: 'image/jpeg' });
  const reply = (status: number, body: unknown = {}) =>
    vi.fn(async () => ({ status, json: async () => body }));

  it('posts the bytes with the device token and returns the image id (201 and 200)', async () => {
    for (const status of [201, 200]) {
      const fetch = reply(status, { imageId: 'img-1' });
      const res = await uploadImage({ base: 'https://s.test', token: 'tok', fetch }, blob);
      expect(res).toEqual({ ok: true, imageId: 'img-1' });
      const [url, init] = fetch.mock.calls[0] as unknown as [
        string,
        { method: string; headers: Record<string, string>; body: Blob },
      ];
      expect(url).toBe('https://s.test/v1/storefront/images');
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({ authorization: 'Bearer tok', 'content-type': 'image/jpeg' });
      expect(init.body).toBe(blob);
    }
  });
  it.each([
    [403, 'forbidden'],
    [401, 'forbidden'],
    [413, 'too_large'],
    [415, 'unsupported'],
    [429, 'rate_limited'],
    [400, 'failed'],
    [503, 'offline'],
  ])('maps %i to %s', async (status, reason) => {
    expect(
      await uploadImage({ base: 'https://s.test', token: 't', fetch: reply(status) }, blob),
    ).toEqual({
      ok: false,
      reason,
    });
  });
  it('is offline when the network fails, unpaired without a server, and checks the size first', async () => {
    const down = vi.fn(async () => {
      throw new TypeError('network');
    });
    expect(await uploadImage({ base: 'https://s.test', token: 't', fetch: down }, blob)).toEqual({
      ok: false,
      reason: 'offline',
    });
    expect(await uploadImage({ base: null, token: '' }, blob)).toEqual({
      ok: false,
      reason: 'unpaired',
    });
    const big = new Blob([new Uint8Array(2 * 1024 * 1024 + 1)], { type: 'image/jpeg' });
    const never = reply(201, { imageId: 'x' });
    expect(await uploadImage({ base: 'https://s.test', token: 't', fetch: never }, big)).toEqual({
      ok: false,
      reason: 'too_large',
    });
    expect(never).not.toHaveBeenCalled();
  });
  it('treats an answer without an id as a failure', async () => {
    expect(
      await uploadImage({ base: 'https://s.test', token: 't', fetch: reply(201, {}) }, blob),
    ).toEqual({
      ok: false,
      reason: 'failed',
    });
  });
});
