import { newId, type DeviceRole } from '@kilo/core';
import type { KiloIdb } from '@kilo/db';

/** Who this device is in the event log. Written on every event; never re-labelled afterwards. */
export interface DeviceIdentity {
  storeId: string;
  deviceId: string;
  /** Role granted at pairing (K-PLT-105). Absent on identities stored before it. */
  role?: DeviceRole;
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
/** Device id of a mobile device, kept after « Se déconnecter » so a new QR re-pairs the same device. */
export const MOBILE_DEVICE_KEY = 'kilo.mobileDeviceId';
export const LEGACY_DEVICE_KEY = 'kilo.deviceId';
export const LEGACY_STORE_ID = 'store-local';

export const EMPTY_SYNC: SyncSettings = { url: '', token: '', storeId: '', deviceId: '' };

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const roleOf = (v: unknown): { role?: DeviceRole } =>
  v === 'register' || v === 'mobile' || v === 'manager' ? { role: v } : {};

export function loadMobileDeviceId(): string | null {
  try {
    return localStorage.getItem(MOBILE_DEVICE_KEY) || null;
  } catch {
    return null;
  }
}
export function saveMobileDeviceId(id: string): void {
  try {
    localStorage.setItem(MOBILE_DEVICE_KEY, id);
  } catch {
    // no storage
  }
}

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
  return s.url && s.token && s.storeId && s.deviceId ? { ...s, ...roleOf(raw?.role) } : null;
}

/** The identity events are written under, or null when the device never chose one. */
export function loadIdentity(): DeviceIdentity | null {
  const paired = loadSync();
  if (paired) {
    return { storeId: paired.storeId, deviceId: paired.deviceId, ...roleOf(paired.role) };
  }
  const own = read(IDENTITY_KEY);
  if (str(own?.storeId) && str(own?.deviceId)) {
    return { storeId: str(own?.storeId), deviceId: str(own?.deviceId), ...roleOf(own?.role) };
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
  write(IDENTITY_KEY, {
    storeId: i.storeId,
    deviceId: i.deviceId,
    ...(i.role ? { role: i.role } : {}),
  });
export function clearSync(): void {
  try {
    localStorage.removeItem(SYNC_KEY);
  } catch {
    // no storage
  }
}

/**
 * A throwaway identity used only to open the local store before pairing. It is never persisted:
 * since the online-only first run, a new device always takes its identity from the server.
 * `local-*` identities written by earlier versions are still read by `loadIdentity`.
 */
export function generateIdentity(): DeviceIdentity {
  return { storeId: `local-${newId().replace(/-/g, '').slice(0, 8)}`, deviceId: newId() };
}

/** `abcd-efgh` and `ABCD EFGH` both become `ABCDEFGH`. */
export const normalizePairingCode = (raw: string): string =>
  raw.toUpperCase().replace(/[\s-]/g, '');

export const PAIRING_CODE_LENGTH = 8;

/** Where the paired identity lives next to the events (IndexedDB `meta` store, key `identity`). */
export interface IdentityStore {
  load: () => Promise<DeviceIdentity | null>;
  save: (identity: DeviceIdentity) => Promise<void>;
}

export const IDENTITY_META_KEY = 'identity';

export function idbIdentityStore(db: KiloIdb): IdentityStore {
  return {
    load: async () => {
      try {
        const raw = JSON.parse((await db.get('meta', IDENTITY_META_KEY)) ?? 'null') as unknown;
        const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : null;
        return str(o?.storeId) && str(o?.deviceId)
          ? { storeId: str(o?.storeId), deviceId: str(o?.deviceId), ...roleOf(o?.role) }
          : null;
      } catch {
        return null;
      }
    },
    save: async (i) => {
      await db.put(
        'meta',
        JSON.stringify({
          storeId: i.storeId,
          deviceId: i.deviceId,
          ...(i.role ? { role: i.role } : {}),
        }),
        IDENTITY_META_KEY,
      );
    },
  };
}

/**
 * Settles which identity this device writes events under.
 * - localStorage has one: it stays, and is copied next to the events when missing there.
 * - localStorage lost but the database kept the identity: restore it from the database.
 * - neither: null. The identity of a stored event is never adopted (it may belong to another
 *   register, and writing under it would fork that chain): the device must be paired again with
 *   a code issued for it, and no event is relabelled.
 */
export async function reconcileIdentity(
  local: DeviceIdentity | null,
  stored: IdentityStore,
): Promise<DeviceIdentity | null> {
  const inDb = await stored.load();
  if (local) {
    if (!inDb || inDb.storeId !== local.storeId || inDb.deviceId !== local.deviceId) {
      await stored.save(local).catch(() => undefined);
    }
    return local;
  }
  if (inDb) {
    saveIdentity(inDb);
    return inDb;
  }
  return null;
}
