import type { LookupResult, ProductLookup } from './product-lookup.js';

export interface LookupCacheStore {
  /** Called after each definitive (found / not_found) result, for optional persistence. */
  persist?(gtin14: string, result: LookupResult): void | Promise<void>;
}

/** In-memory LRU in front of a lookup. `unavailable` results are never cached. */
export class CachedLookup implements ProductLookup {
  private readonly map = new Map<string, LookupResult>();

  constructor(
    private readonly inner: ProductLookup,
    private readonly store: LookupCacheStore = {},
    private readonly capacity = 500,
  ) {}

  /** Preload entries (e.g. from persistence). */
  seed(gtin14: string, result: LookupResult): void {
    if (result.status !== 'unavailable') this.put(gtin14, result);
  }

  async lookup(gtin14: string): Promise<LookupResult> {
    const hit = this.map.get(gtin14);
    if (hit) {
      this.map.delete(gtin14);
      this.map.set(gtin14, hit);
      return hit;
    }
    const result = await this.inner.lookup(gtin14);
    if (result.status !== 'unavailable') {
      this.put(gtin14, result);
      try {
        await this.store.persist?.(gtin14, result);
      } catch {
        // persistence is best-effort
      }
    }
    return result;
  }

  private put(key: string, value: LookupResult): void {
    this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.capacity) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
  }
}
