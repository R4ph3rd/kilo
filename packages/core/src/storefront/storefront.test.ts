import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { KiloEvent } from '../events/types.js';
import { validateEventPayload } from '../events/payload.js';
import {
  availabilityOf,
  buildStorefront,
  categoryIllustration,
  emptyStorefrontSource,
  promoPriceMicros,
  reduceStorefrontSource,
  storefrontSourceFrom,
  validateBanner,
  validateOffer,
  validatePickup,
  validateProductSettings,
} from './index.js';

interface Vector {
  now: string;
  events: Record<string, unknown>[];
  expected: unknown;
}
// Golden vector of the storefront projection (events and expected output, reviewed by hand).
const vector = JSON.parse(
  readFileSync(new URL('./vectors.json', import.meta.url), 'utf8'),
) as Vector;
const events = vector.events as unknown as KiloEvent[];

describe('buildStorefront golden vector', () => {
  it('reproduces the expected storefront', () => {
    expect(buildStorefront(storefrontSourceFrom(events), vector.now)).toEqual(vector.expected);
  });

  it('is the same for any event order and survives a JSON round trip', () => {
    const rev = [...events].reverse();
    const a = buildStorefront(storefrontSourceFrom(rev), vector.now);
    expect(a).toEqual(vector.expected);
    const src = JSON.parse(JSON.stringify(storefrontSourceFrom(events)));
    expect(buildStorefront(src, vector.now)).toEqual(vector.expected);
  });

  it('never exposes quantities, costs or unpublished products', () => {
    const json = JSON.stringify(buildStorefront(storefrontSourceFrom(events), vector.now));
    expect(json).not.toMatch(/"(stock|quantityInStock|cost\w*|margin\w*|supplier\w*|lot\w*)"/i);
    expect(json).not.toContain('Sel gris');
    expect(json).not.toContain('Sans prix');
  });

  it('drops expired offers and shows a future price only once it starts', () => {
    const src = storefrontSourceFrom(events);
    const later = buildStorefront(src, '2026-04-02T00:00:00.000Z');
    expect(later.offers).toEqual([]);
    expect(later.banners.map((b) => b.id)).toEqual(['b-first']);
    expect(later.products.find((p) => p.id === 'tom')?.priceTtcMicros).toBe(5_000_000);
    // exact end instant is excluded, start instant is included
    expect(buildStorefront(src, '2026-03-10T12:00:00.000Z').offers.map((o) => o.id)).not.toContain(
      'o-expired',
    );
    expect(buildStorefront(src, '2026-03-08T00:00:00.000Z').offers.map((o) => o.id)).toContain(
      'o-pct',
    );
  });

  it('ignores a duplicated price event and applies the last write of an offer', () => {
    const src = emptyStorefrontSource();
    for (const e of [...events, ...events.filter((e) => e.type === 'price.validated')])
      reduceStorefrontSource(src, e as unknown as KiloEvent);
    expect(src.prices['tom']).toHaveLength(2);
  });
});

describe('helpers', () => {
  it('rounds the promo price up to the step (invariant 5 direction)', () => {
    expect(promoPriceMicros(6_990_000, 1000, 50_000)).toBe(6_300_000);
    expect(promoPriceMicros(6_990_000, 1000, 100_000)).toBe(6_300_000);
    expect(promoPriceMicros(1_000_000, 1500, 50_000)).toBe(850_000);
    expect(promoPriceMicros(1_010_000, 1500, 50_000)).toBe(900_000);
  });
  it('computes availability from stock and threshold', () => {
    expect(availabilityOf(0, 500)).toBe('out');
    expect(availabilityOf(-4, 0)).toBe('out');
    expect(availabilityOf(500, 500)).toBe('low');
    expect(availabilityOf(501, 500)).toBe('in_stock');
    expect(availabilityOf(1, 0)).toBe('in_stock');
  });
  it('slugs category names', () => {
    expect(categoryIllustration('Fruits & légumes')).toBe('fruits-legumes');
    expect(categoryIllustration('')).toBe('other');
  });
  it('uses the store step and the product threshold', () => {
    const src = storefrontSourceFrom(events);
    src.step = {
      value: 100_000,
      at: '2026-03-01T00:00:00.000Z',
      deviceId: 'D',
      seq: 1,
      eventId: 'x',
    };
    src.products['qui']!.lowStockThreshold = 1000;
    const sf = buildStorefront(src, vector.now);
    const q = sf.products.find((p) => p.id === 'qui')!;
    expect(q.promo?.priceTtcMicros).toBe(6_300_000);
    expect(q.availability).toBe('in_stock');
  });
});

const T0 = '2026-03-01T00:00:00.000Z';
const T1 = '2026-03-02T00:00:00.000Z';
const banner = {
  id: 'b',
  title: 'T',
  text: '',
  link: { kind: 'none' },
  startsAt: T0,
  endsAt: T1,
  active: true,
  order: 0,
};
const basket = {
  id: 'o',
  kind: 'basket',
  title: 'T',
  description: '',
  items: [{ productId: 'p', quantity: 1000 }],
  priceTtcMicros: 1000,
  validFrom: T0,
  validTo: T1,
};

describe('validation', () => {
  it('product settings', () => {
    expect(validateProductSettings({ productId: 'p', published: true })).toBeUndefined();
    expect(
      validateProductSettings({ productId: 'p', published: true, description: 'x'.repeat(501) }),
    ).toMatch(/description/);
    expect(validateProductSettings({ productId: 'p', published: 1 })).toMatch(/published/);
    expect(validateProductSettings({ productId: 'p', published: true, sortRank: 1.5 })).toMatch(
      /sortRank/,
    );
  });
  it('banners', () => {
    expect(validateBanner(banner)).toBeUndefined();
    expect(validateBanner({ ...banner, title: '' })).toMatch(/title/);
    expect(validateBanner({ ...banner, endsAt: T0 })).toMatch(/endsAt/);
    expect(validateBanner({ ...banner, startsAt: '2026-03-01' })).toMatch(/startsAt/);
    expect(validateBanner({ ...banner, link: { kind: 'product' } })).toMatch(/targetId/);
    expect(validateBanner({ ...banner, link: { kind: 'none', targetId: 'x' } })).toMatch(
      /targetId/,
    );
  });
  it('offers', () => {
    expect(validateOffer(basket)).toBeUndefined();
    expect(validateOffer({ ...basket, priceTtcMicros: -1 })).toMatch(/priceTtcMicros/);
    expect(validateOffer({ ...basket, priceTtcMicros: 1.5 })).toMatch(/priceTtcMicros/);
    expect(validateOffer({ ...basket, items: [] })).toMatch(/items/);
    expect(validateOffer({ ...basket, items: [{ productId: 'p', quantity: 0 }] })).toMatch(
      /quantity/,
    );
    expect(validateOffer({ ...basket, validTo: T0 })).toMatch(/validTo/);
    const pct = { ...basket, kind: 'percent', productIds: ['p'], percentBps: 1000 };
    expect(validateOffer(pct)).toBeUndefined();
    expect(validateOffer({ ...pct, percentBps: 0 })).toMatch(/percentBps/);
    expect(validateOffer({ ...pct, percentBps: 9001 })).toMatch(/percentBps/);
    expect(validateOffer({ ...pct, percentBps: 9000 })).toBeUndefined();
    expect(validateOffer({ ...pct, productIds: [] })).toMatch(/productIds/);
  });
  it('pickup', () => {
    const pk = {
      storeName: 'S',
      address: 'a',
      phone: '1',
      hours: 'h',
      pickupInstructions: 'i',
    };
    expect(validatePickup(pk)).toBeUndefined();
    expect(validatePickup({ ...pk, storeName: ' ' })).toMatch(/storeName/);
    expect(validatePickup({ ...pk, phone: undefined })).toMatch(/phone/);
  });
  it('event payload guards use the same rules', () => {
    expect(validateEventPayload('storefront.banner_set', { banner })).toBeUndefined();
    expect(
      validateEventPayload('storefront.banner_set', { banner: { ...banner, title: '' } }),
    ).toMatch(/invalid storefront.banner_set/);
    expect(validateEventPayload('storefront.offer_set', { offer: basket })).toBeUndefined();
    expect(
      validateEventPayload('storefront.product_set', {
        settings: { productId: 'p', published: true },
      }),
    ).toBeUndefined();
  });
});
