import { beforeEach, describe, expect, it } from 'vitest';
import { initialMapping, missingGroups, rememberMapping } from './mapping';

beforeEach(() => localStorage.clear());

describe('column choice', () => {
  it('is reused by header name for the next file of the same source', () => {
    rememberMapping('geskopro', 'products', ['Code', 'Intitulé'], { externalId: 0, name: 1 });
    const next = initialMapping('geskopro', 'products', ['Intitulé', 'Code'], [], {});
    expect(next).toEqual({ mapping: { externalId: 1, name: 0 }, reused: true });
  });

  it('falls back to the suggestion when a column is gone or now hidden', () => {
    rememberMapping('geskopro', 'products', ['Code', 'Intitulé'], { externalId: 0, name: 1 });
    expect(initialMapping('geskopro', 'products', ['Code'], [], { name: 0 }).reused).toBe(false);
    expect(initialMapping('geskopro', 'products', ['Code', 'Intitulé'], [1], {}).reused).toBe(
      false,
    );
    expect(initialMapping('autre', 'products', ['Code', 'Intitulé'], [], {}).reused).toBe(false);
  });

  it('keeps header names only, never a value', () => {
    rememberMapping('geskopro', 'stock', ['Stock'], { quantity: 0 });
    expect(localStorage.getItem('kilo.import.mapping.geskopro.stock')).toBe('{"quantity":"Stock"}');
  });

  it('asks for one product identifier for stock', () => {
    expect(missingGroups('stock', { quantity: 0 })).toEqual([
      ['externalId', 'gtin', 'itemCode', 'name'],
    ]);
    expect(missingGroups('stock', { quantity: 0, gtin: 1 })).toEqual([]);
  });
});
