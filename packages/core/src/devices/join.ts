// Pure contract (K-PLT-160): the 6-digit codes a manager shows on the main till so that another
// device joins the store (`POST /v1/stores/:storeId/join-codes`, `POST /join`). No I/O.
import type { DeviceRole } from './mobile-setup.js';

export const JOIN_ROLES = ['till', 'back-office', 'phone'] as const;
export type JoinRole = (typeof JOIN_ROLES)[number];

export const JOIN_DEVICE_ROLES: Record<JoinRole, DeviceRole> = {
  till: 'register',
  'back-office': 'manager',
  phone: 'mobile',
};

export const JOIN_CODE_LENGTH = 6;
export const JOIN_CODE_TTL_MS = 10 * 60_000;
export const JOIN_MAX_LIVE_CODES = 3;
export const JOIN_DEVICE_NAME_MAX = 60;

/** Body of the code request. */
export interface JoinCodeRequest {
  role: JoinRole;
}

export interface JoinCodeResult {
  /** 6 digits, leading zeros kept: always a string. */
  code: string;
  storeId: string;
  role: JoinRole;
  deviceRole: DeviceRole;
  /** UTC ISO 8601. */
  expiresAt: string;
  /**
   * `http://<ip>:<port>` of the server on the store network, private ranges first, never
   * loopback; empty when the server has no LAN address.
   */
  lanUrls: string[];
}

/** Body of `POST /join`. */
export interface JoinRequest {
  code: string;
  /** Shown to the manager; 1 to 60 characters. */
  deviceName: string;
  /** Phones only: the id to reclaim after signing out (same rule as `POST /pair`). */
  deviceId?: string;
}

/** 200 of `POST /join`: the same shape as `POST /pair`. */
export interface JoinResult {
  storeId: string;
  deviceId: string;
  token: string;
  role: DeviceRole;
}

/** Spaces and dashes are accepted (`123 456`). Undefined when it is not 6 digits. */
export function normalizeJoinCode(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || raw.length > 20) return undefined;
  const code = raw.replace(/[\s-]/g, '');
  return /^\d{6}$/.test(code) ? code : undefined;
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

export function normalizeDeviceName(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || CONTROL.test(raw)) return undefined;
  const name = raw.trim();
  return name.length >= 1 && name.length <= JOIN_DEVICE_NAME_MAX ? name : undefined;
}
