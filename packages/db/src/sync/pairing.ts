import type { DeviceRole } from '@kilo/core';
import { TransportError, assertSecureServerUrl, type SyncFetch } from './transport.js';

export interface PairedIdentity {
  storeId: string;
  deviceId: string;
  token: string;
  /** Role of the device. Servers older than K-PLT-105 omit it: then `manager`. */
  role: DeviceRole;
}

/** Exchanges a one-time pairing code for the device identity and token. */
export async function pairDevice(
  serverUrl: string,
  code: string,
  fetchFn: SyncFetch = (url, init) => globalThis.fetch(url, init),
  /** Mobile only: the device id to keep after a logout (K-PLT-105). The server may ignore it. */
  previousDeviceId?: string,
): Promise<PairedIdentity> {
  const base = assertSecureServerUrl(serverUrl);
  let res: Awaited<ReturnType<SyncFetch>>;
  try {
    res = await fetchFn(base.href.replace(/\/+$/, '') + '/pair', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, ...(previousDeviceId ? { deviceId: previousDeviceId } : {}) }),
    });
  } catch (err) {
    throw new TransportError(err instanceof Error ? err.message : 'network error', 0);
  }
  const json = await res.json().catch(() => undefined);
  if (res.status < 200 || res.status >= 300) {
    throw new TransportError(`pairing refused with ${res.status}`, res.status, json);
  }
  const v = json as (Partial<Omit<PairedIdentity, 'role'>> & { role?: unknown }) | null | undefined;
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
  const role: DeviceRole =
    v.role === 'register' || v.role === 'mobile' || v.role === 'manager' ? v.role : 'manager';
  return { storeId: v.storeId, deviceId: v.deviceId, token: v.token, role };
}
