import { describe, expect, it } from 'vitest';
import { ILLUSTRATION_TABLE, toStoreCategory } from './illustration';

describe('toStoreCategory', () => {
  it('maps exact slugs', () => {
    for (const [slug, id] of Object.entries(ILLUSTRATION_TABLE))
      expect(toStoreCategory(slug)).toBe(id);
  });
  it.each([
    ['thes-et-cafes', 'boissons'],
    ['jus-de-fruits', 'boissons'],
    ['fruits-de-saison', 'fruits'],
    ['legumes-racines', 'legumes'],
    ['bonbons-et-confiseries', 'vrac-sucre'],
    ['cereales-bio', 'vrac-sale'],
    ['produits-laitiers', 'autre'],
    ['laitages', 'cremerie'],
    ['savons-naturels', 'hygiene'],
    ['divers', 'autre'],
    ['', 'autre'],
  ])('%s -> %s', (slug, id) => expect(toStoreCategory(slug)).toBe(id));
  it('returns autre for undefined and unknown', () => {
    expect(toStoreCategory(undefined)).toBe('autre');
    expect(toStoreCategory('zzz')).toBe('autre');
  });
});
