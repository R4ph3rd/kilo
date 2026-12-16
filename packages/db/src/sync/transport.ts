import type { KiloEvent } from '@kilo/core';

export interface PushResult {
  accepted: number;
  duplicates: number;
  cursor: number;
}

export interface PullResult {
  events: KiloEvent[];
  cursor: number;
  more: boolean;
}

/** How a device talks to the sync server. */
export interface SyncTransport {
  push(storeId: string, deviceId: string, events: KiloEvent[]): Promise<PushResult>;
  pull(storeId: string, after: number, limit: number): Promise<PullResult>;
}

/** Network or server failure. `status` is 0 when no response was received. */
export class TransportError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = 'TransportError';
  }
  /** A chain fork or contradiction: retrying the same batch will not help. */
  get isConflict(): boolean {
    return this.status === 409;
  }
}

function parseIPv4(host: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const o = m.slice(1).map(Number);
  return o.every((n) => n <= 255) ? o : null;
}

/**
 * True when a hostname designates a machine on the store LAN or this machine (pure).
 * Accepts: localhost, 127/8, ::1, 10/8, 172.16/12, 192.168/16, 169.254/16, IPv6 ULA fc00::/7 and
 * link-local fe80::/10, names ending in `.local`, and dotless names (e.g. `kilo-server`).
 * Refuses public IPs, public domain names, and 100.64/10 (carrier-grade NAT: shared with other
 * customers of the ISP, so not a private network; a Tailscale-style address needs https).
 * Brackets around IPv6 literals are tolerated.
 */
export function isLanHost(hostname: string): boolean {
  let h = hostname.trim().toLowerCase();
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
  if (h.endsWith('.')) h = h.slice(0, -1);
  if (h === '') return false;
  if (h.includes(':')) {
    if (h === '::1') return true;
    if (!/^[0-9a-f:.]+$/.test(h)) return false;
    const first = h.split(':')[0] ?? '';
    if (first === '') return false;
    const v = parseInt(first, 16);
    if (Number.isNaN(v)) return false;
    return (v & 0xfe00) === 0xfc00 || (v & 0xffc0) === 0xfe80;
  }
  const ip = parseIPv4(h);
  if (ip) {
    const [a, b] = ip as [number, number, number, number];
    return (
      a === 127 ||
      a === 10 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254)
    );
  }
  if (/^[0-9.]+$/.test(h)) return false; // malformed numeric: never a name
  return h === 'localhost' || h.endsWith('.local') || !h.includes('.');
}

/**
 * Throws unless the URL is https, or http to a store-LAN host (see isLanHost). Bearer tokens
 * travel in it: plain http is accepted on the LAN only (checklist M6-6, provisional).
 */
export function assertSecureServerUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Invalid server URL');
  }
  if (url.protocol === 'https:') return url;
  if (url.protocol === 'http:' && isLanHost(url.hostname)) return url;
  throw new Error(
    'Server URL must use https; http is allowed only for localhost, private LAN addresses (10/8, 172.16/12, 192.168/16, 169.254/16, fc00::/7, fe80::/10) and .local or dotless names',
  );
}

export interface RawResponse {
  status: number;
  json: unknown;
}

/** Shared REST mapping; subclasses supply the wire. */
export abstract class RestTransport implements SyncTransport {
  protected abstract request(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
  ): Promise<RawResponse>;

  async push(storeId: string, deviceId: string, events: KiloEvent[]): Promise<PushResult> {
    const res = await this.call('POST', `/v1/stores/${encodeURIComponent(storeId)}/events`, {
      deviceId,
      events,
    });
    return res as PushResult;
  }

  async pull(storeId: string, after: number, limit: number): Promise<PullResult> {
    const res = await this.call(
      'GET',
      `/v1/stores/${encodeURIComponent(storeId)}/events?after=${after}&limit=${limit}`,
    );
    return res as PullResult;
  }

  private async call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> {
    let res: RawResponse;
    try {
      res = await this.request(method, path, body);
    } catch (err) {
      throw new TransportError(err instanceof Error ? err.message : 'network error', 0);
    }
    if (res.status < 200 || res.status >= 300) {
      throw new TransportError(`sync server answered ${res.status}`, res.status, res.json);
    }
    return res.json;
  }
}

export type SyncFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<{ status: number; json(): Promise<unknown> }>;

export class HttpTransport extends RestTransport {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly fetchFn: SyncFetch = (url, init) => globalThis.fetch(url, init),
  ) {
    super();
    assertSecureServerUrl(baseUrl);
  }

  protected async request(method: 'GET' | 'POST', path: string, body?: unknown) {
    const res = await this.fetchFn(this.baseUrl.replace(/\/+$/, '') + path, {
      method,
      headers: {
        authorization: `Bearer ${this.token}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: res.status, json: await res.json().catch(() => undefined) };
  }
}

/** Structural subset of a Fastify instance, so this package needs no server dependency. */
export interface InjectableApp {
  inject(opts: {
    method: 'GET' | 'POST';
    url: string;
    headers?: Record<string, string>;
    payload?: unknown;
  }): PromiseLike<{ statusCode: number; json(): unknown }>;
}

/** Talks to an in-process app, for tests. */
export class InProcessTransport extends RestTransport {
  constructor(
    private readonly app: InjectableApp,
    private readonly token: string,
  ) {
    super();
  }

  protected async request(method: 'GET' | 'POST', path: string, body?: unknown) {
    const res = await this.app.inject({
      method,
      url: path,
      headers: { authorization: `Bearer ${this.token}` },
      ...(body === undefined ? {} : { payload: body }),
    });
    let json: unknown;
    try {
      json = res.json();
    } catch {
      json = undefined;
    }
    return { status: res.statusCode, json };
  }
}
