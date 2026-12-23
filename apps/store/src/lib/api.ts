import type { Storefront } from '@kilo/core';
import { DEMO_STOREFRONT } from './demo';
import { demoPhotoSrc, preloadDemoPhotos } from './demoPhotos';
import { decodeImages, heroPlateProducts } from './landing';

export interface StoreConfig {
  /** Base URL of the Kilo server. Empty: same origin (the server serves the site at /boutique/). */
  apiBaseUrl: string;
  demo: boolean;
}

export type LoadFailure = 'config' | 'network' | 'server' | 'not_configured';

export class StoreLoadError extends Error {
  constructor(
    readonly reason: LoadFailure,
    message: string,
  ) {
    super(message);
  }
}

/** `?demo=1` in the page address or `"demo": true` in config.json. */
export function demoRequested(search: string): boolean {
  return new URLSearchParams(search).get('demo') === '1';
}

export async function loadConfig(
  search: string,
  fetchImpl: typeof fetch = fetch,
): Promise<StoreConfig> {
  if (demoRequested(search)) return { apiBaseUrl: '', demo: true };
  let raw: unknown;
  try {
    const res = await fetchImpl('config.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(String(res.status));
    raw = await res.json();
  } catch {
    throw new StoreLoadError('config', 'config.json missing or unreadable');
  }
  const c = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    apiBaseUrl: typeof c.apiBaseUrl === 'string' ? c.apiBaseUrl.replace(/\/+$/, '') : '',
    demo: c.demo === true,
  };
}

/** A storefront answer with the ETag it came with, kept to revalidate cheaply on refresh. */
export interface StorefrontSnapshot {
  storefront: Storefront;
  etag: string | null;
}

/**
 * Reads the storefront. `generatedAt` is the instant the content was produced, not « now »: it is never
 * used as a clock. With `previous`, sends `If-None-Match`; a 304 gives the same snapshot back.
 */
export async function fetchStorefront(
  config: StoreConfig,
  fetchImpl: typeof fetch = fetch,
  previous?: StorefrontSnapshot,
): Promise<StorefrontSnapshot> {
  if (config.demo) {
    await preloadDemoPhotos();
    // The first screen never shows empty plates: the hero cut-outs are decoded before the page.
    await decodeImages(
      heroPlateProducts(DEMO_STOREFRONT).map((p) => demoPhotoSrc(p.imageId, 'full')),
    );
    return { storefront: DEMO_STOREFRONT, etag: null };
  }
  let res: Response;
  try {
    const headers: Record<string, string> = {};
    if (previous?.etag) headers['If-None-Match'] = previous.etag;
    res = await fetchImpl(`${config.apiBaseUrl}/v1/public/storefront`, { headers });
  } catch {
    throw new StoreLoadError('network', 'storefront unreachable');
  }
  if (res.status === 304 && previous) return previous;
  if (res.status === 404) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (body?.error === 'store_not_found')
      throw new StoreLoadError('not_configured', 'store has no storefront yet');
  }
  if (!res.ok) throw new StoreLoadError('server', `storefront answered ${res.status}`);
  try {
    const storefront = (await res.json()) as Storefront;
    return { storefront, etag: res.headers?.get?.('ETag') ?? null };
  } catch {
    throw new StoreLoadError('server', 'storefront answer is not JSON');
  }
}

export function imageUrl(config: StoreConfig, imageId: string | undefined): string | undefined {
  return imageId
    ? `${config.apiBaseUrl}/v1/public/images/${encodeURIComponent(imageId)}`
    : undefined;
}
