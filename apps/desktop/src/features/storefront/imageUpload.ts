// Product, banner and offer photos (D6): resized in the browser, then sent to the server. Offline,
// a refusal or a bad file are results, never exceptions.

/** Longest side kept, JPEG quality, and the server limit (K-PLT-117). */
export const MAX_SIDE = 1200;
export const JPEG_QUALITY = 0.85;
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

/** Size after fitting the longest side within `max`; never enlarges. Integer maths. */
export function fitWithin(
  width: number,
  height: number,
  max: number = MAX_SIDE,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const long = Math.max(width, height);
  if (long <= max) return { width, height };
  return {
    width: Math.max(1, Math.floor((width * max) / long)),
    height: Math.max(1, Math.floor((height * max) / long)),
  };
}

export interface DecodedImage {
  width: number;
  height: number;
  /** What the canvas draws. */
  source: unknown;
  close?: () => void;
}
export interface CanvasLike {
  getContext(kind: '2d'): {
    drawImage(source: never, x: number, y: number, w: number, h: number): void;
    fillRect(x: number, y: number, w: number, h: number): void;
    fillStyle: string;
  } | null;
  toBlob(done: (blob: Blob | null) => void, type: string, quality: number): void;
  width: number;
  height: number;
}
/** Browser parts of the resize, replaceable in tests. */
export interface ResizeEnv {
  decode(file: Blob): Promise<DecodedImage>;
  createCanvas(width: number, height: number): CanvasLike;
  /** Ground colour under transparent pixels (from the theme tokens), or '' for none. */
  ground(): string;
}

export const browserEnv: ResizeEnv = {
  async decode(file) {
    const bmp = await createImageBitmap(file);
    return { width: bmp.width, height: bmp.height, source: bmp, close: () => bmp.close() };
  },
  createCanvas(width, height) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c as unknown as CanvasLike;
  },
  ground: () => getComputedStyle(document.documentElement).getPropertyValue('--surface').trim(),
};

/** Test seam: the environment `resizeImage` uses when none is given. */
export const resizeSeam: { env: ResizeEnv } = { env: browserEnv };

export type ResizeResult =
  { ok: true; blob: Blob } | { ok: false; reason: 'unsupported' | 'failed' };

/** Fits the picture within 1200 px on its long side and encodes JPEG at about 0.85. */
export async function resizeImage(
  file: Blob,
  env: ResizeEnv = resizeSeam.env,
  max: number = MAX_SIDE,
): Promise<ResizeResult> {
  if (!/^image\//.test(file.type)) return { ok: false, reason: 'unsupported' };
  let img: DecodedImage;
  try {
    img = await env.decode(file);
  } catch {
    return { ok: false, reason: 'unsupported' };
  }
  try {
    const size = fitWithin(img.width, img.height, max);
    if (size.width === 0) return { ok: false, reason: 'unsupported' };
    const canvas = env.createCanvas(size.width, size.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, reason: 'failed' };
    const ground = env.ground();
    if (ground !== '') {
      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, size.width, size.height);
    }
    ctx.drawImage(img.source as never, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, 'image/jpeg', JPEG_QUALITY),
    );
    return blob ? { ok: true, blob } : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  } finally {
    img.close?.();
  }
}

export type UploadFailure =
  'unpaired' | 'offline' | 'forbidden' | 'too_large' | 'unsupported' | 'rate_limited' | 'failed';
export type UploadResult = { ok: true; imageId: string } | { ok: false; reason: UploadFailure };

type UploadFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: Blob },
) => Promise<{ status: number; json(): Promise<unknown> }>;

/** POST /v1/storefront/images with the device token (manager only on the server). Never throws. */
export async function uploadImage(
  opts: { base: string | null; token: string; fetch?: UploadFetch },
  blob: Blob,
): Promise<UploadResult> {
  if (opts.base === null) return { ok: false, reason: 'unpaired' };
  if (blob.size > MAX_UPLOAD_BYTES) return { ok: false, reason: 'too_large' };
  const fetchFn: UploadFetch = opts.fetch ?? ((url, init) => globalThis.fetch(url, init));
  try {
    const res = await fetchFn(`${opts.base}/v1/storefront/images`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${opts.token}`,
        'content-type': blob.type || 'image/jpeg',
      },
      body: blob,
    });
    if (res.status === 200 || res.status === 201) {
      const body = (await res.json().catch(() => null)) as { imageId?: unknown } | null;
      return typeof body?.imageId === 'string' && body.imageId !== ''
        ? { ok: true, imageId: body.imageId }
        : { ok: false, reason: 'failed' };
    }
    if (res.status === 401 || res.status === 403) return { ok: false, reason: 'forbidden' };
    if (res.status === 413) return { ok: false, reason: 'too_large' };
    if (res.status === 415) return { ok: false, reason: 'unsupported' };
    if (res.status === 429) return { ok: false, reason: 'rate_limited' };
    return { ok: false, reason: res.status >= 500 ? 'offline' : 'failed' };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}
