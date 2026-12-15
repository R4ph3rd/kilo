import type { PinCredential } from '@kilo/core';

export const PIN_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;
/** Formats accepted when checking a PIN against an existing credential (legacy 4-digit PINs included). */
const PIN_FORMAT = /^\d{4,8}$/;
/** Format required for any new or changed PIN. */
const NEW_PIN_FORMAT = /^\d{6,8}$/;

export function isValidPinFormat(pin: unknown): pin is string {
  return typeof pin === 'string' && PIN_FORMAT.test(pin);
}

/** New and changed PINs must have 6 to 8 digits. Existing 4-digit credentials still verify. */
export function isValidNewPinFormat(pin: unknown): pin is string {
  return typeof pin === 'string' && NEW_PIN_FORMAT.test(pin);
}

const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string): Uint8Array => {
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
};

async function derive(pin: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const subtle = globalThis.crypto.subtle;
  const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    HASH_BITS,
  );
  return new Uint8Array(bits);
}

/** Constant-time comparison: always walks the longer input, no early exit on a mismatch. */
export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export async function hashPin(pin: string, salt?: Uint8Array): Promise<PinCredential> {
  if (!isValidNewPinFormat(pin)) throw new Error('PIN must be 6 to 8 digits');
  const s = salt ?? globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  return {
    algo: 'PBKDF2-SHA256',
    iterations: PIN_ITERATIONS,
    salt: toHex(s),
    hash: toHex(await derive(pin, s, PIN_ITERATIONS)),
  };
}

export async function verifyPin(pin: string, credential: PinCredential): Promise<boolean> {
  if (typeof pin !== 'string' || credential.algo !== 'PBKDF2-SHA256') return false;
  // Synced events are untrusted: a credential must carry exactly the local iteration count.
  if (credential.iterations !== PIN_ITERATIONS) return false;
  if (!/^([0-9a-f]{2})+$/.test(credential.salt) || !/^([0-9a-f]{2})+$/.test(credential.hash)) {
    return false;
  }
  const derived = await derive(pin, fromHex(credential.salt), credential.iterations);
  return timingSafeEqualBytes(derived, fromHex(credential.hash));
}
