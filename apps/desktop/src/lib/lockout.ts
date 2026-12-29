/** How long the server locks an address out after too many attempts, when it does not say. */
export const DEFAULT_LOCKOUT_S = 15 * 60;

/** Seconds to wait after a 429, from `Retry-After` when the answer carries it. */
export function retryAfterSeconds(res: unknown): number {
  const headers = (res as { headers?: { get(name: string): string | null } }).headers;
  const wait = Number(headers?.get('retry-after') ?? '');
  return Number.isFinite(wait) && wait > 0 ? wait : DEFAULT_LOCKOUT_S;
}

export const lockoutMinutes = (seconds: number = DEFAULT_LOCKOUT_S): number =>
  Math.ceil(seconds / 60);
