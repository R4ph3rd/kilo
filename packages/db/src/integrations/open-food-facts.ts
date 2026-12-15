import type { LookupResult, ProductLookup, ProductProposal } from './product-lookup.js';

export type FetchLike = (
  url: string,
  init: { signal: AbortSignal; headers: Record<string, string> },
) => Promise<{ status: number; text(): Promise<string> }>;

export interface OpenFoodFactsOptions {
  fetch: FetchLike;
  baseUrl?: string;
  timeoutMs?: number;
  /** Ignored in plain browser contexts, where app_name/app_version query params are used. */
  userAgent?: string;
}

const MAX_LEN = 200;
const MAX_TAGS = 50;

/** The 14 EU allergens, keyed by OFF tag. */
export const EU_ALLERGENS_FR: Record<string, string> = {
  'en:gluten': 'Gluten',
  'en:crustaceans': 'Crustacés',
  'en:eggs': 'Œufs',
  'en:fish': 'Poissons',
  'en:peanuts': 'Arachides',
  'en:soybeans': 'Soja',
  'en:milk': 'Lait',
  'en:nuts': 'Fruits à coque',
  'en:celery': 'Céleri',
  'en:mustard': 'Moutarde',
  'en:sesame-seeds': 'Graines de sésame',
  'en:sulphur-dioxide-and-sulphites': 'Anhydride sulfureux et sulfites',
  'en:lupin': 'Lupin',
  'en:molluscs': 'Mollusques',
};

function str(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (t.length === 0 || t.length > MAX_LEN) return undefined;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(t)) return undefined;
  return t;
}

function tags(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v.slice(0, MAX_TAGS)) {
    const t = str(item);
    if (t) out.push(t);
  }
  return out;
}

function prettyTag(tag: string): string {
  const i = tag.indexOf(':');
  return (i >= 0 ? tag.slice(i + 1) : tag).replace(/-/g, ' ');
}

/** Plain browser (not Tauri): User-Agent is a forbidden header in fetch. */
function isBrowserContext(): boolean {
  const w = (globalThis as { window?: object }).window;
  return typeof w !== 'undefined' && !('__TAURI_INTERNALS__' in w);
}

export class OpenFoodFactsLookup implements ProductLookup {
  private readonly fetchFn: FetchLike;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly userAgent: string;
  private readonly browser: boolean;

  constructor(opts: OpenFoodFactsOptions) {
    this.fetchFn = opts.fetch;
    this.baseUrl = (opts.baseUrl ?? 'https://world.openfoodfacts.org').replace(/\/+$/, '');
    this.timeoutMs = opts.timeoutMs ?? 3000;
    this.userAgent = opts.userAgent ?? 'Kilo/0.1 (caisse vrac)';
    this.browser = isBrowserContext();
  }

  async lookup(gtin14: string): Promise<LookupResult> {
    if (!/^\d{14}$/.test(gtin14)) return { status: 'unavailable', reason: 'invalid_gtin' };
    // OFF indexes EAN-13 without the GTIN-14 padding zero.
    const code = gtin14.startsWith('0') ? gtin14.slice(1) : gtin14;
    const url =
      `${this.baseUrl}/api/v2/product/${code}.json` +
      '?fields=product_name,product_name_fr,brands,allergens_tags,origins,categories_tags,quantity' +
      (this.browser ? '&app_name=Kilo&app_version=0.1' : '');

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve('timeout');
      }, this.timeoutMs);
    });

    try {
      const work = (async () => {
        const res = await this.fetchFn(url, {
          signal: controller.signal,
          headers: this.browser
            ? { Accept: 'application/json' }
            : { 'User-Agent': this.userAgent, Accept: 'application/json' },
        });
        if (res.status === 404) return { status: 'not_found' } as LookupResult;
        if (res.status !== 200) {
          return { status: 'unavailable', reason: `http_${res.status}` } as LookupResult;
        }
        return parse(await res.text());
      })();
      work.catch(() => undefined);
      const r = await Promise.race([work, timeout]);
      if (r === 'timeout') return { status: 'unavailable', reason: 'timeout' };
      return r;
    } catch {
      return { status: 'unavailable', reason: 'network_error' };
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }
}

function parse(text: string): LookupResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { status: 'unavailable', reason: 'invalid_json' };
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    return { status: 'unavailable', reason: 'invalid_response' };
  }
  const root = json as Record<string, unknown>;
  if (root.status === 0) return { status: 'not_found' };
  if (root.status !== 1) return { status: 'unavailable', reason: 'invalid_response' };
  const p = root.product;
  if (typeof p !== 'object' || p === null || Array.isArray(p)) {
    return { status: 'unavailable', reason: 'invalid_response' };
  }
  const prod = p as Record<string, unknown>;
  const name = str(prod.product_name_fr) ?? str(prod.product_name);
  if (!name) return { status: 'unavailable', reason: 'invalid_response' };

  const proposal: ProductProposal = {
    name,
    allergens: tags(prod.allergens_tags).map((t) => EU_ALLERGENS_FR[t] ?? t),
  };
  const brand = str(prod.brands);
  if (brand) proposal.brand = brand;
  const origin = str(prod.origins);
  if (origin) proposal.origin = origin;
  const cat = tags(prod.categories_tags);
  const lastCat = cat[cat.length - 1];
  if (lastCat) proposal.categoryHint = prettyTag(lastCat);
  const qty = str(prod.quantity);
  if (qty) proposal.quantityLabel = qty;
  return { status: 'found', proposal };
}
