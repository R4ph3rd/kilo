import type { Storefront, StorefrontProduct } from '@kilo/core';

/**
 * Words of a category slug that mark loose goods. The public storefront carries no product kind, so the
 * aisle decides. A positive list: an unknown aisle is not counted (no invented claim, D10).
 */
const BULK_WORDS = new Set([
  'vrac',
  'cereale',
  'cereales',
  'legumineuse',
  'legumineuses',
  'farine',
  'farines',
  'epices',
  'pates',
  'secs',
  'graines',
  'noix',
  'riz',
  'bonbons',
  'confiserie',
  'the',
  'thes',
  'cafe',
  'cafes',
]);

/** Products sold loose by weight: sold by the kilo, in a vrac aisle. Fresh produce is not one of them. */
export function bulkProducts({ products, categories }: Storefront): StorefrontProduct[] {
  const bulkAisles = new Set(
    categories
      .filter((c) => c.illustration.split('-').some((w) => BULK_WORDS.has(w)))
      .map((c) => c.id),
  );
  return products.filter((p) => p.unit === 'kg' && bulkAisles.has(p.categoryId));
}

/** Products on the hero plates: featured ones with a photo first, then any photo, three distinct pictures. */
export function heroPlateProducts({ products }: Storefront): StorefrontProduct[] {
  return [...products.filter((p) => p.featured), ...products]
    .filter((p) => p.imageId)
    .filter((p, i, all) => all.findIndex((q) => q.imageId === p.imageId) === i)
    .slice(0, 3);
}

/** A broken or slow picture never holds the page back longer than this. */
const DECODE_TIMEOUT_MS = 3000;

/** Downloads and decodes pictures so that they paint with the first frame. Never rejects. */
export async function decodeImages(urls: (string | undefined)[]): Promise<void> {
  await Promise.all(
    urls.map(async (url) => {
      if (!url) return;
      const img = new Image();
      if (typeof img.decode !== 'function') return;
      img.src = url;
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        img.decode().catch(() => undefined),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, DECODE_TIMEOUT_MS);
        }),
      ]);
      clearTimeout(timer);
    }),
  );
}
