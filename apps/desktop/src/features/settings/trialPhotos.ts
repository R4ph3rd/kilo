import type { Kilo, StorefrontProductRow } from '@kilo/db';
import { uploadImage, type UploadFailure } from '../storefront/imageUpload';

// K-PLT-125: the trial greengrocer store carries illustrations of fresh produce (K-ANA-012). They
// are bundled lazily (one URL per file, never inlined) and sent to the server after the dataset is
// loaded, or later from Gestion. Only products that carry a `photo` key get one.

/** The server accepts 30 uploads per device per minute (K-PLT-117): one every two seconds. */
export const UPLOAD_INTERVAL_MS = 2000;
/** Wait used when a 429 carries no usable Retry-After. */
export const DEFAULT_RETRY_AFTER_MS = 60_000;
export const MAX_RATE_RETRIES = 5;

const urls = import.meta.glob('../../../../../analytics/fixtures/product-photos/*.webp', {
  query: '?url',
  import: 'default',
}) as Record<string, () => Promise<string>>;

const keyOfPath = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.webp$/, '');

/** Keys of the bundled photos. */
export const bundledPhotoKeys = (): string[] => Object.keys(urls).map(keyOfPath);

/** Fetches the 600x600 WebP of a key as a Blob (at upload time only). */
export async function loadPhotoBlob(key: string): Promise<Blob> {
  const path = Object.keys(urls).find((p) => keyOfPath(p) === key);
  if (!path) throw new Error(`no bundled photo for ${key}`);
  const url = await urls[path]!();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`photo ${key}: ${res.status}`);
  const blob = await res.blob();
  return blob.type === 'image/webp' ? blob : new Blob([blob], { type: 'image/webp' });
}

interface PhotoFixture {
  products: { ref: string; name: string }[];
  storefront?: { products: { product: string; photo?: string }[] };
}

/** Product name -> photo key, from the greengrocer fixture (the bulk fixture has no photos). */
export async function trialPhotoKeysByName(): Promise<Map<string, string>> {
  const mod = await import('../../../../../analytics/fixtures/pilot_greengrocer.json');
  const fx = mod.default as unknown as PhotoFixture;
  const nameOf = new Map(fx.products.map((p) => [p.ref, p.name]));
  const out = new Map<string, string>();
  for (const p of fx.storefront?.products ?? []) {
    const name = nameOf.get(p.product);
    if (p.photo && name !== undefined) out.set(name, p.photo);
  }
  return out;
}

export interface PhotoJob {
  row: StorefrontProductRow;
  key: string;
}

/** Published products that have a photo key and no image yet. */
export function photoJobs(
  rows: readonly StorefrontProductRow[],
  keyByName: ReadonlyMap<string, string>,
  has: (key: string) => boolean = () => true,
): PhotoJob[] {
  return rows.flatMap((row) => {
    const key = keyByName.get(row.name);
    return key !== undefined && has(key) && row.settings.published && !row.settings.imageId
      ? [{ row, key }]
      : [];
  });
}

export type PhotoStop = Exclude<UploadFailure, 'rate_limited' | 'too_large' | 'unsupported'>;
export interface PhotoRunResult {
  /** Products that got an imageId in this run. */
  sent: number;
  /** Products skipped after a refused file or an exhausted rate-limit retry. */
  failed: number;
  total: number;
  cancelled: boolean;
  /** Set when the run stopped early (offline, unpaired, forbidden). */
  stopped?: PhotoStop;
}

export interface PhotoRunOptions {
  kilo: Pick<Kilo, 'saveProductOnline'>;
  base: string | null;
  token: string;
  jobs: readonly PhotoJob[];
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  fetch?: typeof globalThis.fetch;
  loadBlob?: (key: string) => Promise<Blob>;
  sleep?: (ms: number) => Promise<void>;
  intervalMs?: number;
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** `Retry-After` in seconds (or an HTTP date) as milliseconds. */
export function retryAfterMs(header: string | null | undefined, nowMs = Date.now()): number {
  if (!header) return DEFAULT_RETRY_AFTER_MS;
  const s = Number(header);
  if (Number.isFinite(s) && s >= 0) return Math.round(s * 1000);
  const at = Date.parse(header);
  return Number.isNaN(at) ? DEFAULT_RETRY_AFTER_MS : Math.max(0, at - nowMs);
}

/**
 * Uploads each distinct key once (the server is idempotent by sha256 anyway), then writes the
 * imageId onto every product that uses it, keeping its other settings. Throttled, honours 429
 * Retry-After, cancellable; products that already have an image are not in `jobs`, so a rerun
 * resumes where the last one stopped.
 */
export async function runPhotoUpload(o: PhotoRunOptions): Promise<PhotoRunResult> {
  const sleep = o.sleep ?? realSleep;
  const load = o.loadBlob ?? loadPhotoBlob;
  const interval = o.intervalMs ?? UPLOAD_INTERVAL_MS;
  const total = o.jobs.length;
  const result: PhotoRunResult = { sent: 0, failed: 0, total, cancelled: false };
  const imageOf = new Map<string, string>();
  const refused = new Set<string>();
  let retryAfter: string | null = null;
  const baseFetch = o.fetch ?? ((u: string, i: RequestInit) => globalThis.fetch(u, i));
  const spy = (async (url: string, init: RequestInit) => {
    const res = await baseFetch(url, init);
    retryAfter = res.headers?.get?.('retry-after') ?? null;
    return res;
  }) as never;
  let first = true;
  let done = 0;
  o.onProgress?.(0, total);

  for (const job of o.jobs) {
    if (o.signal?.aborted) return { ...result, cancelled: true };
    let imageId = imageOf.get(job.key);
    if (imageId === undefined && !refused.has(job.key)) {
      if (!first) await sleep(interval);
      first = false;
      let blob: Blob;
      try {
        blob = await load(job.key);
      } catch {
        refused.add(job.key);
        blob = new Blob([]);
      }
      for (let attempt = 0; !refused.has(job.key) && imageId === undefined; attempt++) {
        if (o.signal?.aborted) return { ...result, cancelled: true };
        const r = await uploadImage({ base: o.base, token: o.token, fetch: spy }, blob);
        if (r.ok) {
          imageId = r.imageId;
          imageOf.set(job.key, r.imageId);
        } else if (r.reason === 'rate_limited') {
          if (attempt >= MAX_RATE_RETRIES) refused.add(job.key);
          else await sleep(retryAfterMs(retryAfter));
        } else if (
          r.reason === 'too_large' ||
          r.reason === 'unsupported' ||
          r.reason === 'failed'
        ) {
          refused.add(job.key);
        } else {
          return { ...result, stopped: r.reason };
        }
      }
    }
    if (imageId === undefined) {
      result.failed++;
    } else {
      const s = job.row.settings;
      try {
        await o.kilo.saveProductOnline({
          productId: job.row.productId,
          published: s.published,
          ...(s.description !== undefined ? { description: s.description } : {}),
          ...(s.featured !== undefined ? { featured: s.featured } : {}),
          ...(s.sortRank !== undefined ? { sortRank: s.sortRank } : {}),
          imageId,
        });
        result.sent++;
      } catch {
        result.failed++;
      }
    }
    done++;
    o.onProgress?.(done, total);
  }
  return result;
}
