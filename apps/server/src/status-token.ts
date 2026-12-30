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
      'KILO_ORDER_TOKEN_SECRET : valeur trop courte, le serveur ne démarre pas. Indiquez au ' +
        `moins ${STATUS_SECRET_MIN_LENGTH} caractères (ou laissez vide).`,
    );
  return v;
}

/**
 * The secret when set, else an HKDF subkey of `signingKey` (the private scalar of the server key,
 * never used directly to sign or check a token).
 */
export function statusKey(signingKey: string, secret: string | undefined): string | Buffer {
  if (secret) return secret;
  return Buffer.from(hkdfSync('sha256', signingKey, '', HKDF_LABEL, 32));
}

export const signStatusToken = (key: string | Buffer, storeId: string, orderId: string): string =>
  createHmac('sha256', key).update(`order-status:${storeId}:${orderId}`).digest('base64url');

export const isStatusToken = (
  key: string | Buffer,
  storeId: string,
  orderId: string,
  token: string,
): boolean => safeEqual(token, signStatusToken(key, storeId, orderId));
