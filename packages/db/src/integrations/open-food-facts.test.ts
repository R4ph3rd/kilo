import { afterEach, describe, expect, it, vi } from 'vitest';
import { CachedLookup } from './cached-lookup.js';
import { OpenFoodFactsLookup, type FetchLike } from './open-food-facts.js';
import type { LookupResult, ProductLookup } from './product-lookup.js';

const GTIN = '03017620422003';

const FOUND = {
  status: 1,
  code: '3017620422003',
  product: {
    product_name: 'Hazelnut spread',
    product_name_fr: 'Pâte à tartiner aux noisettes',
    brands: 'Marque Test',
    allergens_tags: ['en:milk', 'en:nuts', 'en:soybeans', 'en:x-unknown'],
    origins: 'France',
    categories_tags: ['en:spreads', 'en:sweet-spreads'],
    quantity: '400 g',
  },
};

function reply(status: number, body: string): FetchLike {
  return async () => ({ status, text: async () => body });
}
const json = (o: unknown, status = 200) => reply(status, JSON.stringify(o));
const make = (f: FetchLike) => new OpenFoodFactsLookup({ fetch: f });

afterEach(() => vi.useRealTimers());

describe('OpenFoodFactsLookup', () => {
  it('maps a found product with French allergens', async () => {
    const r = await make(json(FOUND)).lookup(GTIN);
    expect(r).toEqual({
      status: 'found',
      proposal: {
        name: 'Pâte à tartiner aux noisettes',
        brand: 'Marque Test',
        allergens: ['Lait', 'Fruits à coque', 'Soja', 'en:x-unknown'],
        origin: 'France',
        categoryHint: 'sweet spreads',
        quantityLabel: '400 g',
      },
    });
  });

  it('falls back to product_name without French name', async () => {
    const r = await make(
      json({ status: 1, product: { product_name: 'Rice', allergens_tags: [] } }),
    ).lookup(GTIN);
    expect(r).toEqual({ status: 'found', proposal: { name: 'Rice', allergens: [] } });
  });

  it('status 0 and HTTP 404 are not_found', async () => {
    expect(await make(json({ status: 0 })).lookup(GTIN)).toEqual({ status: 'not_found' });
    expect(await make(json({ status: 0 }, 404)).lookup(GTIN)).toEqual({ status: 'not_found' });
  });

  it('sends the generic user agent, fields and 13-digit code', async () => {
    const spy = vi.fn(json(FOUND));
    await make(spy).lookup(GTIN);
    const [url, init] = spy.mock.calls[0]!;
    expect(url).toBe(
      'https://world.openfoodfacts.org/api/v2/product/3017620422003.json?fields=product_name,product_name_fr,brands,allergens_tags,origins,categories_tags,quantity',
    );
    expect(init.headers['User-Agent']).toBe('Kilo/0.1 (caisse vrac)');
  });

  it('browser context: no User-Agent, app_name and app_version query params', async () => {
    vi.stubGlobal('window', {});
    try {
      const spy = vi.fn(json(FOUND));
      await make(spy).lookup(GTIN);
      const [url, init] = spy.mock.calls[0]!;
      expect(url).toMatch(/&app_name=Kilo&app_version=0\.1$/);
      expect(init.headers['User-Agent']).toBeUndefined();
      expect(init.headers.Accept).toBe('application/json');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('Tauri context keeps the User-Agent header', async () => {
    vi.stubGlobal('window', { __TAURI_INTERNALS__: {} });
    try {
      const spy = vi.fn(json(FOUND));
      await new OpenFoodFactsLookup({ fetch: spy, userAgent: 'X/1' }).lookup(GTIN);
      const [url, init] = spy.mock.calls[0]!;
      expect(url).not.toContain('app_name');
      expect(init.headers['User-Agent']).toBe('X/1');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('malformed payloads are unavailable', async () => {
    for (const body of ['{"status":1}', '{"status":1,"product":[]}', '[]', '"x"', '{"status":7}']) {
      const r = await make(reply(200, body)).lookup(GTIN);
      expect(r.status).toBe('unavailable');
    }
    expect(
      (await make(json({ status: 1, product: { product_name: 42 } })).lookup(GTIN)).status,
    ).toBe('unavailable');
  });

  it('drops oversized strings; unusable name is unavailable', async () => {
    const big = 'x'.repeat(201);
    const r = await make(
      json({
        status: 1,
        product: { product_name: 'Ok', brands: big, quantity: big, allergens_tags: [big, 5] },
      }),
    ).lookup(GTIN);
    expect(r).toEqual({ status: 'found', proposal: { name: 'Ok', allergens: [] } });
    const r2 = await make(json({ status: 1, product: { product_name: big } })).lookup(GTIN);
    expect(r2.status).toBe('unavailable');
  });

  it('HTML error page, 500 and network errors are unavailable and never throw', async () => {
    expect(await make(reply(200, '<html>Oops</html>')).lookup(GTIN)).toEqual({
      status: 'unavailable',
      reason: 'invalid_json',
    });
    expect((await make(reply(503, '<html></html>')).lookup(GTIN)).status).toBe('unavailable');
    const boom: FetchLike = async () => {
      throw new Error('offline');
    };
    expect(await make(boom).lookup(GTIN)).toEqual({
      status: 'unavailable',
      reason: 'network_error',
    });
  });

  it('rejects invalid gtin without fetching', async () => {
    const spy = vi.fn(json(FOUND));
    expect((await make(spy).lookup('abc')).status).toBe('unavailable');
    expect(spy).not.toHaveBeenCalled();
  });

  it('times out when fetch never resolves', async () => {
    vi.useFakeTimers();
    const hang: FetchLike = () => new Promise(() => undefined);
    const p = new OpenFoodFactsLookup({ fetch: hang, timeoutMs: 3000 }).lookup(GTIN);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await p).toEqual({ status: 'unavailable', reason: 'timeout' });
  });
});

describe('CachedLookup', () => {
  function counting(result: LookupResult) {
    const calls: string[] = [];
    const inner: ProductLookup = {
      lookup: async (g) => {
        calls.push(g);
        return result;
      },
    };
    return { inner, calls };
  }
  const found: LookupResult = { status: 'found', proposal: { name: 'A', allergens: [] } };

  it('caches definitive results and persists them', async () => {
    const { inner, calls } = counting(found);
    const persist = vi.fn();
    const c = new CachedLookup(inner, { persist });
    await c.lookup('1');
    await c.lookup('1');
    expect(calls).toEqual(['1']);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('does not cache unavailable', async () => {
    const { inner, calls } = counting({ status: 'unavailable', reason: 'timeout' });
    const c = new CachedLookup(inner);
    await c.lookup('1');
    await c.lookup('1');
    expect(calls).toEqual(['1', '1']);
  });

  it('evicts least recently used beyond capacity', async () => {
    const { inner, calls } = counting(found);
    const c = new CachedLookup(inner, {}, 2);
    await c.lookup('1');
    await c.lookup('2');
    await c.lookup('1'); // refresh 1
    await c.lookup('3'); // evicts 2
    await c.lookup('1');
    await c.lookup('2');
    expect(calls).toEqual(['1', '2', '3', '2']);
  });

  it('survives a failing persistence callback', async () => {
    const { inner } = counting(found);
    const c = new CachedLookup(inner, {
      persist: () => {
        throw new Error('disk');
      },
    });
    expect((await c.lookup('1')).status).toBe('found');
  });
});
