import { newId } from '@kilo/core';

/** Who this device is in the event log. Written on every event; never re-labelled afterwards. */
export interface DeviceIdentity {
  storeId: string;
  deviceId: string;
}

/**
 * Pairing credentials, stored under `kilo.sync`. The token is a device credential kept in
 * localStorage: accepted for the MVP. It lets this device push and pull events of its own store,
 * and is readable by any script on the origin (including the /storybook/ route of the web build).
 */
export interface SyncSettings extends DeviceIdentity {
  url: string;
  token: string;
}

export const SYNC_KEY = 'kilo.sync';
export const IDENTITY_KEY = 'kilo.identity';
/** Pre-pairing installs: a random device id under the shared store id. */
export const LEGACY_DEVICE_KEY = 'kilo.deviceId';
export const LEGACY_STORE_ID = 'store-local';

export const EMPTY_SYNC: SyncSettings = { url: '', token: '', storeId: '', deviceId: '' };

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function read(key: string): Record<string, unknown> | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null') as unknown;
    return typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage refused: the value still applies for this session
  }
}

/** Paired credentials, or null when the device is not paired. */
export function loadSync(): SyncSettings | null {
  const raw = read(SYNC_KEY);
  const s = {
    url: str(raw?.url),
    token: str(raw?.token),
    storeId: str(raw?.storeId),
    deviceId: str(raw?.deviceId),
  };
  return s.url && s.token && s.storeId && s.deviceId ? s : null;
}

/** The identity events are written under, or null when the device never chose one. */
export function loadIdentity(): DeviceIdentity | null {
  const paired = loadSync();
  if (paired) return { storeId: paired.storeId, deviceId: paired.deviceId };
  const own = read(IDENTITY_KEY);
  if (str(own?.storeId) && str(own?.deviceId)) {
    return { storeId: str(own?.storeId), deviceId: str(own?.deviceId) };
  }
  try {
    const legacy = localStorage.getItem(LEGACY_DEVICE_KEY);
    if (legacy) return { storeId: LEGACY_STORE_ID, deviceId: legacy };
  } catch {
    // no storage
  }
  return null;
}

export const saveSync = (s: SyncSettings): void => write(SYNC_KEY, s);
export const saveIdentity = (i: DeviceIdentity): void =>
  write(IDENTITY_KEY, { storeId: i.storeId, deviceId: i.deviceId });
export function clearSync(): void {
  try {
    localStorage.removeItem(SYNC_KEY);
  } catch {
    // no storage
  }
}

/** A unique identity for a device used offline only: an admin can issue a pairing code for it. */
export function generateIdentity(): DeviceIdentity {
  return { storeId: `local-${newId().replace(/-/g, '').slice(0, 8)}`, deviceId: newId() };
}

/** `abcd-efgh` and `ABCD EFGH` both become `ABCDEFGH`. */
export const normalizePairingCode = (raw: string): string =>
  raw.toUpperCase().replace(/[\s-]/g, '');

export const PAIRING_CODE_LENGTH = 8;
