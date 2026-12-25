// Status tokens of public orders: a stateless HMAC of the order, given to whoever placed it.
import { createHmac, hkdfSync } from 'node:crypto';
import { safeEqual } from './pairing.js';

export const STATUS_SECRET_MIN_LENGTH = 32;
const HKDF_LABEL = 'kilo-order-status';

/**
 * Parses `KILO_ORDER_TOKEN_SECRET`. Unset or empty: undefined (derived from the server key). A
 * short value throws: it would make the status links guessable.
 */
export function parseOrderTokenSecret(raw: string | undefined): string | undefined {
  const v = raw?.trim();
  if (!v) return undefined;
  if (v.length < STATUS_SECRET_MIN_LENGTH)
    throw new Error(
      `KILO_ORDER_TOKEN_SECRET must be at least ${STATUS_SECRET_MIN_LENGTH} characters`,
    );
  return v;
}

export interface StatusKeys {
  /** Signs new tokens. */
  current: string | Buffer;
  /** Also accepted: the key used before the dedicated one (only while no secret is set). */
  previous?: string;
}

/** `signingKey` is the private scalar of the server key. It is never used directly any more. */
export function statusKeys(signingKey: string, secret: string | undefined): StatusKeys {
  if (secret) return { current: secret };
  return {
    current: Buffer.from(hkdfSync('sha256', signingKey, '', HKDF_LABEL, 32)),
    previous: signingKey,
  };
}

const mac = (key: string | Buffer, storeId: string, orderId: string): string =>
  createHmac('sha256', key).update(`order-status:${storeId}:${orderId}`).digest('base64url');

export const signStatusToken = (keys: StatusKeys, storeId: string, orderId: string): string =>
  mac(keys.current, storeId, orderId);

export function isStatusToken(
  keys: StatusKeys,
  storeId: string,
  orderId: string,
  token: string,
): boolean {
  if (safeEqual(token, mac(keys.current, storeId, orderId))) return true;
  return keys.previous !== undefined && safeEqual(token, mac(keys.previous, storeId, orderId));
}
