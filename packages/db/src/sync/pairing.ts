import { TransportError, assertSecureServerUrl, type SyncFetch } from './transport.js';

export interface PairedIdentity {
  storeId: string;
  deviceId: string;
  token: string;
}

/** Exchanges a one-time pairing code for the device identity and token. */
export async function pairDevice(
  serverUrl: string,
  code: string,
  fetchFn: SyncFetch = (url, init) => globalThis.fetch(url, init),
): Promise<PairedIdentity> {
  const base = assertSecureServerUrl(serverUrl);
  let res: Awaited<ReturnType<SyncFetch>>;
  try {
    res = await fetchFn(base.href.replace(/\/+$/, '') + '/pair', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    });
  } catch (err) {
    throw new TransportError(err instanceof Error ? err.message : 'network error', 0);
  }
  const json = await res.json().catch(() => undefined);
  if (res.status < 200 || res.status >= 300) {
    throw new TransportError(`pairing refused with ${res.status}`, res.status, json);
  }
  const v = json as Partial<PairedIdentity> | null | undefined;
  if (
    !v ||
    typeof v.storeId !== 'string' ||
    typeof v.deviceId !== 'string' ||
    typeof v.token !== 'string' ||
    !v.storeId ||
    !v.deviceId ||
    !v.token
  ) {
    throw new TransportError('pairing response is malformed', res.status, json);
  }
  return { storeId: v.storeId, deviceId: v.deviceId, token: v.token };
}
