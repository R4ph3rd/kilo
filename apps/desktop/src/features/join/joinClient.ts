import {
  isLanHost,
  type JoinCodeResult,
  type JoinRequest,
  type JoinResult,
  type JoinRole,
} from '@kilo/core';
import type { PairedIdentity, SyncFetch } from '@kilo/db';
import { serverUrlProblem } from '../installer/api';
import { normalizeServerUrl } from '../../app/serverUrl';

/** Port of a Kilo Serveur when the address typed by hand names none. */
const DEFAULT_SERVER_PORT = 3000;
/** One address that does not answer must not hold up the next one. */
export const JOIN_ATTEMPT_TIMEOUT_MS = 8000;

export type JoinFailureKind = 'invalid' | 'locked' | 'network' | 'lanOnly' | 'fault';

export class JoinFailure extends Error {
  constructor(
    readonly kind: JoinFailureKind,
    /** `locked`: how long the server asks to wait. */
    readonly waitSeconds = 0,
  ) {
    super(kind);
  }
}

/**
 * A server address typed by hand: « 192.168.1.20:3000 » is read as http on the store network.
 * Returns the address to call, or why it is refused (LAN http policy).
 */
export function typedServerUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; reason: 'badUrl' | 'insecure' } {
  const text = raw.trim();
  const bare = !/^https?:/i.test(text);
  let candidate = bare ? `http://${text}` : text;
  if (bare && /^[^/]+$/.test(text) && !/:\d+$/.test(text) && isLanHost(text)) {
    candidate = `http://${text}:${DEFAULT_SERVER_PORT}`;
  }
  const url = text === '' ? null : normalizeServerUrl(candidate);
  if (url === null) return { ok: false, reason: 'badUrl' };
  const problem = serverUrlProblem(url);
  return problem === null ? { ok: true, url } : { ok: false, reason: problem };
}

/** `fetch` answers have headers; the `SyncFetch` type does not say so. */
type WithHeaders = { headers?: { get(name: string): string | null } };

async function attempt(
  url: string,
  body: JoinRequest,
  request: SyncFetch,
  timeoutMs: number,
): Promise<PairedIdentity> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let res: Awaited<ReturnType<SyncFetch>>;
  try {
    res = await Promise.race([
      request(`${url}/join`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      new Promise<never>((_, fail) => {
        timer = setTimeout(() => fail(new Error('timeout')), timeoutMs);
      }),
    ]);
  } catch {
    throw new JoinFailure('network');
  } finally {
    clearTimeout(timer);
  }
  const json = (await res.json().catch(() => null)) as
    (Partial<JoinResult> & { error?: string }) | null;
  if (res.status === 429) {
    const wait = Number((res as unknown as WithHeaders).headers?.get('retry-after') ?? '');
    throw new JoinFailure('locked', Number.isFinite(wait) && wait > 0 ? wait : 15 * 60);
  }
  if (res.status === 400 && json?.error === 'invalid_code') throw new JoinFailure('invalid');
  if (res.status === 403) throw new JoinFailure('lanOnly');
  // Not a Kilo server (or an older one) at this address: the next one may be.
  if (res.status === 404) throw new JoinFailure('network');
  if (res.status !== 200 || !json?.storeId || !json.deviceId || !json.token || !json.role) {
    throw new JoinFailure('fault');
  }
  return { storeId: json.storeId, deviceId: json.deviceId, token: json.token, role: json.role };
}

/**
 * `POST /join` on each address in turn; only an address that does not answer moves on to the next
 * one, so a refused code is never tried twice.
 */
export async function joinStore(
  urls: string[],
  body: JoinRequest,
  request: SyncFetch,
  timeoutMs = JOIN_ATTEMPT_TIMEOUT_MS,
): Promise<{ url: string; grant: PairedIdentity }> {
  for (const url of urls) {
    try {
      return { url, grant: await attempt(url, body, request, timeoutMs) };
    } catch (e) {
      if (!(e instanceof JoinFailure) || e.kind !== 'network') throw e;
    }
  }
  throw new JoinFailure('network');
}

export type JoinCodeProblem = 'offline' | 'forbidden' | 'fault';

/** A manager device asks its server for a join code (K-PLT-160). */
export async function createJoinCode(
  base: string,
  token: string,
  storeId: string,
  role: JoinRole,
  request: SyncFetch,
): Promise<JoinCodeResult | JoinCodeProblem> {
  let res: Awaited<ReturnType<SyncFetch>>;
  try {
    res = await request(`${base}/v1/stores/${encodeURIComponent(storeId)}/join-codes`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ role }),
    });
  } catch {
    return 'offline';
  }
  if (res.status === 401 || res.status === 403) return 'forbidden';
  const body = (await res.json().catch(() => null)) as Partial<JoinCodeResult> | null;
  if (res.status !== 200 || !body?.code || !body.expiresAt) return 'fault';
  return body as JoinCodeResult;
}
