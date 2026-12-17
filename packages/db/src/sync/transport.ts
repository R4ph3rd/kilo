import { isLanHost, type KiloEvent } from '@kilo/core';

/** Re-exported so existing importers (desktop app, tests) keep `isLanHost` from `@kilo/db`. */
export { isLanHost } from '@kilo/core';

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
