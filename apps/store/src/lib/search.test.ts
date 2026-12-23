import { describe, expect, it } from 'vitest';
import { DEMO_STOREFRONT } from './demo';
import { normalize, searchProducts } from './search';

describe('search', () => {
  it('normalizes accents, case and ligatures', () => {
    expect(normalize('  CRÈMERIE Œuf d’or ')).toBe('cremerie oeuf d or');
  });
  it('matches name and description, accent and case insensitive', () => {
    const ids = (q: string) => searchProducts(DEMO_STOREFRONT.products, q).map((p) => p.id);
    expect(ids('CLEMENTINES')).toEqual(['p-clementines']);
    expect(ids('the vert')).toEqual(['p-the']);
    expect(ids('cueillies')).toContain('p-poires');
    expect(ids('')).toEqual([]);
    expect(ids('zzzz')).toEqual([]);
  });
});
