import { describe, expect, it } from 'vitest';
import {
  decodeLowStock,
  decodePinned,
  decodeWeighedLayout,
  encodePinned,
  isItemCode,
  isWeighedLayoutPattern,
  lowStockKey,
  validateEventPayload,
} from '../index.js';

describe('POS settings helpers', () => {
  it('round-trips an ordered pinned list and drops duplicates', () => {
    expect(decodePinned(encodePinned(['b', 'a', 'b']))).toEqual(['b', 'a']);
  });
  it('decodes garbage pinned values to an empty list', () => {
    for (const v of [undefined, null, 3, true, 'x', '{}', '[1,2]', ''])
      expect(decodePinned(v as never)).toEqual(v === '[1,2]' ? [] : []);
    expect(decodePinned('["a",1,"",null,"c"]')).toEqual(['a', 'c']);
  });
  it('validates weighed layout patterns', () => {
    expect(isWeighedLayoutPattern('2IIIIIPPPPPPC')).toBe(true);
    expect(isWeighedLayoutPattern('2IIIIIWWWWWWC')).toBe(true);
    for (const p of ['2IIIIIPPPPPC', '2IIIIIPPWWWWC', '2PPPPPPPPPPPC', 'xIIIIIPPPPPPC', 3, null])
      expect(isWeighedLayoutPattern(p)).toBe(false);
    expect(decodeWeighedLayout('nope')).toBeNull();
    expect(decodeWeighedLayout('2IIIIIPPPPPPC')).toBe('2IIIIIPPPPPPC');
  });
  it('reads low-stock thresholds and item codes', () => {
    expect(lowStockKey('p1')).toBe('lowStock:p1');
    expect(decodeLowStock(5000)).toBe(5000);
    expect(decodeLowStock(-1)).toBe(0);
    expect(decodeLowStock('5')).toBe(0);
    expect(isItemCode('00123')).toBe(true);
    for (const c of ['', 'a1', '12345678901234', 12, '1 2']) expect(isItemCode(c)).toBe(false);
  });
});

describe('settings.changed and itemCode guards', () => {
  it('accepts string, integer, boolean, null; rejects floats and objects', () => {
    for (const value of ['x', 3, true, null])
      expect(validateEventPayload('settings.changed', { key: 'k', value })).toBeUndefined();
    for (const value of [1.5, NaN, [], {}, undefined])
      expect(validateEventPayload('settings.changed', { key: 'k', value })).toBeDefined();
  });
  it('accepts a digit item code in product.updated, null to clear, rejects the rest', () => {
    const ok = (itemCode: unknown) =>
      validateEventPayload('product.updated', { productId: 'p', changes: { itemCode } });
    expect(ok('00123')).toBeUndefined();
    expect(ok(null)).toBeUndefined();
    expect(ok('12a')).toBeDefined();
    expect(ok('')).toBeDefined();
    expect(ok(123)).toBeDefined();
  });
});
