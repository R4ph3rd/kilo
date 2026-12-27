/** Keys a `WindowLimiter` holds at most. */
export const LIMITER_MAX_KEYS = 10_000;
/** Expired entries removed per request: more than one, so the map drains faster than it fills. */
const EVICT_PER_TAKE = 2;

/**
 * Fixed window counter per key, in memory. Each call does a constant amount of work: entries are
 * kept in window-start order, so expired ones are removed from the front and, when the map is
 * full, the oldest one makes room (its client starts a new window).
 */
export class WindowLimiter {
  private readonly hits = new Map<string, { since: number; n: number }>();
  constructor(
    private readonly limit: { max: number; windowMs: number },
    private readonly maxKeys = LIMITER_MAX_KEYS,
  ) {}

  get size(): number {
    return this.hits.size;
  }

  /** Milliseconds to wait when `key` used up its window, else 0. Counts nothing. */
  retryAfterMs(key: string, now: number): number {
    const h = this.hits.get(key);
    if (!h || h.n < this.limit.max) return 0;
    return Math.max(0, h.since + this.limit.windowMs - now);
  }

  /** 0 when allowed (and counted), else the milliseconds to wait. */
  take(key: string, now: number): number {
    let evicted = 0;
    for (const [k, v] of this.hits) {
      if (evicted++ >= EVICT_PER_TAKE || now - v.since < this.limit.windowMs) break;
      this.hits.delete(k);
    }
    let h = this.hits.get(key);
    if (!h || now - h.since >= this.limit.windowMs) {
      // Delete first: a new window goes to the back.
      this.hits.delete(key);
      if (this.hits.size >= this.maxKeys) this.hits.delete(this.hits.keys().next().value!);
      this.hits.set(key, (h = { since: now, n: 0 }));
    }
    if (h.n >= this.limit.max) return h.since + this.limit.windowMs - now;
    h.n++;
    return 0;
  }
}
