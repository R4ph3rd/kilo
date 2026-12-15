/** Errors are codes, not exceptions. */
export type Result<T, E extends string = string> = { ok: true; value: T } | { ok: false; error: E };

export function ok<T>(value: T): { ok: true; value: T } {
  return { ok: true, value };
}

export function err<E extends string>(error: E): { ok: false; error: E } {
  return { ok: false, error };
}

/** One cent in micro-euros. */
export const CENT = 10_000n;

/** Integer division of non-negative n by positive d, half up. */
export function divHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

/** Round a non-negative micro amount (as bigint) half up to the cent. */
export function roundToCent(n: bigint): bigint {
  return divHalfUp(n, CENT) * CENT;
}
