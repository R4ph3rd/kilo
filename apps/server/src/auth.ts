import { createHash, timingSafeEqual } from 'node:crypto';
import type { DeviceRole } from '@kilo/core';

export interface DeviceIdentity {
  storeId: string;
  deviceId: string;
  /** Absent for static `KILO_DEVICE_TOKENS` entries: they hold no role and cannot issue codes. */
  role?: DeviceRole;
}

/**
 * Never quotes the value, not even in part: it holds the tokens (K-PLT-159). For the same reason
 * the thrown error has no `cause` (a `JSON.parse` message quotes its input).
 */
export const DEVICE_TOKENS_MESSAGE =
  'KILO_DEVICE_TOKENS : valeur invalide, le serveur ne démarre pas. Attendu : un objet JSON ' +
  '{"<jeton>": {"storeId": "<magasin>", "deviceId": "<appareil>"}} (ou laissez vide).';

const digest = (s: string) => createHash('sha256').update(s).digest();

export class DeviceTokens {
  private readonly entries: { digest: Buffer; identity: DeviceIdentity }[];

  constructor(map: Record<string, DeviceIdentity>) {
    this.entries = Object.entries(map).map(([token, identity]) => ({
      digest: digest(token),
      identity,
    }));
  }

  /** Constant-time lookup across all configured tokens. */
  lookup(token: string): DeviceIdentity | undefined {
    const d = digest(token);
    let found: DeviceIdentity | undefined;
    for (const e of this.entries) {
      if (timingSafeEqual(d, e.digest)) found = e.identity;
    }
    return found;
  }

  get size(): number {
    return this.entries.length;
  }

  /**
   * Parse `KILO_DEVICE_TOKENS`: JSON map of token to {storeId, deviceId}. Throws
   * `DEVICE_TOKENS_MESSAGE` on any invalid value.
   */
  static fromEnv(raw: string | undefined): DeviceTokens {
    if (!raw) return new DeviceTokens({});
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(DEVICE_TOKENS_MESSAGE);
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error(DEVICE_TOKENS_MESSAGE);
    }
    const map: Record<string, DeviceIdentity> = {};
    for (const [token, v] of Object.entries(parsed)) {
      const id = v as Partial<DeviceIdentity> | null;
      if (!id || typeof id.storeId !== 'string' || typeof id.deviceId !== 'string') {
        throw new Error(DEVICE_TOKENS_MESSAGE);
      }
      map[token] = { storeId: id.storeId, deviceId: id.deviceId };
    }
    return new DeviceTokens(map);
  }
}
