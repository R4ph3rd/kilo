import type { Storefront } from '@kilo/core';
import { DEMO_STOREFRONT } from './demo';

export interface StoreConfig {
  /** Base URL of the Kilo server. Empty: same origin (the server serves the site at /boutique/). */
  apiBaseUrl: string;
  demo: boolean;
}

export class StoreLoadError extends Error {
  constructor(
    readonly reason: 'config' | 'network' | 'server',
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

export async function fetchStorefront(
  config: StoreConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<Storefront> {
  if (config.demo) return DEMO_STOREFRONT;
  let res: Response;
  try {
    res = await fetchImpl(`${config.apiBaseUrl}/v1/public/storefront`);
  } catch {
    throw new StoreLoadError('network', 'storefront unreachable');
  }
  if (!res.ok) throw new StoreLoadError('server', `storefront answered ${res.status}`);
  try {
    return (await res.json()) as Storefront;
  } catch {
    throw new StoreLoadError('server', 'storefront answer is not JSON');
  }
}

export function imageUrl(config: StoreConfig, imageId: string | undefined): string | undefined {
  return imageId
    ? `${config.apiBaseUrl}/v1/public/images/${encodeURIComponent(imageId)}`
    : undefined;
}
