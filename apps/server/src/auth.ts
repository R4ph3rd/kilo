import { createHash, timingSafeEqual } from 'node:crypto';
import type { DeviceRole } from '@kilo/core';

export interface DeviceIdentity {
  storeId: string;
  deviceId: string;
  /** Absent for static `KILO_DEVICE_TOKENS` entries: they hold no role and cannot issue codes. */
  role?: DeviceRole;
}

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

  /** Parse `KILO_DEVICE_TOKENS`: JSON map of token to {storeId, deviceId}. */
  static fromEnv(raw: string | undefined): DeviceTokens {
    if (!raw) return new DeviceTokens({});
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('KILO_DEVICE_TOKENS must be a JSON object');
    }
    const map: Record<string, DeviceIdentity> = {};
    for (const [token, v] of Object.entries(parsed)) {
      const id = v as Partial<DeviceIdentity> | null;
      if (!id || typeof id.storeId !== 'string' || typeof id.deviceId !== 'string') {
        throw new Error('KILO_DEVICE_TOKENS entries need storeId and deviceId');
      }
      map[token] = { storeId: id.storeId, deviceId: id.deviceId };
    }
    return new DeviceTokens(map);
  }
}
