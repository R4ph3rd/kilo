import type { StorefrontProduct } from '@kilo/core';

/** Lower-case, accent-free, apostrophes and ligatures folded, spaces collapsed. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every word of the query must appear in the name or the description (accent and case insensitive). */
export function searchProducts(products: StorefrontProduct[], query: string): StorefrontProduct[] {
  const terms = normalize(query).split(' ').filter(Boolean);
  if (terms.length === 0) return [];
  return products.filter((p) => {
    const haystack = normalize(`${p.name} ${p.description}`);
    return terms.every((term) => haystack.includes(term));
  });
}
