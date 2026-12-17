import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

/** No 0/O, 1/I/L: a code read aloud or copied by hand stays unambiguous. */
export const PAIRING_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const PAIRING_CODE_LENGTH = 8;
export const PAIRING_TTL_MS = 15 * 60_000;
/** Mobile setup codes (shown as a QR code on a screen) live shorter than admin ones. */
export const MOBILE_PAIRING_TTL_MS = 5 * 60_000;
export const PAIR_MAX_FAILURES = 5;
export const PAIR_LOCKOUT_MS = 15 * 60_000;

export const sha256Hex = (s: string): string => createHash('sha256').update(s).digest('hex');

export function generatePairingCode(): string {
  let out = '';
  for (let i = 0; i < PAIRING_CODE_LENGTH; i++) {
    out += PAIRING_ALPHABET[randomInt(PAIRING_ALPHABET.length)];
  }
  return out;
}

/** Uppercases and drops spaces and dashes, so `abcd-efgh` is accepted. */
export function normalizePairingCode(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]/g, '');
}

export function isWellFormedCode(code: string): boolean {
  return (
    code.length === PAIRING_CODE_LENGTH && [...code].every((c) => PAIRING_ALPHABET.includes(c))
  );
}

/** 32 random bytes, base64url. */
export const generateToken = (): string => randomBytes(32).toString('base64url');

export const generateDeviceId = (): string => randomUUID();

export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(
    createHash('sha256').update(a).digest(),
    createHash('sha256').update(b).digest(),
  );
}

/** In-memory per-key failure counter with lockout. */
export class FailureLimiter {
  private readonly state = new Map<string, { failures: number; lockedUntil: number }>();
  constructor(
    private readonly maxFailures = PAIR_MAX_FAILURES,
    private readonly lockoutMs = PAIR_LOCKOUT_MS,
  ) {}

  /** Milliseconds left on the lockout, or 0 when the key may try. */
  retryAfterMs(key: string, now: number): number {
    const s = this.state.get(key);
    if (!s) return 0;
    if (s.lockedUntil > now) return s.lockedUntil - now;
    if (s.lockedUntil !== 0) this.state.delete(key); // lockout over: fresh start
    return 0;
  }

  fail(key: string, now: number): void {
    const s = this.state.get(key) ?? { failures: 0, lockedUntil: 0 };
    s.failures++;
    if (s.failures >= this.maxFailures) s.lockedUntil = now + this.lockoutMs;
    this.state.set(key, s);
  }

  succeed(key: string): void {
    this.state.delete(key);
  }
}
