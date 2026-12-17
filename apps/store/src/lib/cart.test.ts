import { describe, expect, it } from 'vitest';
import {
  CART_STORAGE_KEY,
  cartReducer,
  cartTotals,
  loadCart,
  resolveCart,
  saveCart,
  type CartLineState,
} from './cart';
import { DEMO_STOREFRONT } from './demo';

const add = (s: CartLineState[], id: string, extra = {}) =>
  cartReducer(s, { type: 'add', line: { kind: 'product', id, name: id, ...extra } });

describe('cart reducer', () => {
  it('adds, increments, sets weight, removes', () => {
    let s = add([], 'p-citrons');
    s = add(s, 'p-citrons', { quantity: 2 });
    expect(s[0]?.quantity).toBe(3);
    s = add(s, 'p-lentilles', { weight: 1000 });
    s = add(s, 'p-lentilles', { weight: 250 });
    expect(s[1]).toMatchObject({ weight: 250, quantity: 1 });
    s = cartReducer(s, { type: 'setWeight', key: 'p:p-lentilles', weight: 2000 });
    expect(s[1]?.weight).toBe(2000);
    s = cartReducer(s, { type: 'setQuantity', key: 'p:p-citrons', quantity: 0 });
    expect(s[0]?.quantity).toBe(1);
    s = cartReducer(s, { type: 'remove', keys: ['p:p-citrons'] });
    expect(s.map((l) => l.key)).toEqual(['p:p-lentilles']);
  });
});

describe('cart persistence', () => {
  it('round-trips, keeps no price, ignores garbage', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    const lines = add([], 'p-citrons', { quantity: 2 });
    saveCart(lines, storage);
    expect(mem.get(CART_STORAGE_KEY)).not.toMatch(/price|Micros/i);
    expect(loadCart(storage)).toEqual(lines);
    mem.set(CART_STORAGE_KEY, '{bad');
    expect(loadCart(storage)).toEqual([]);
    mem.set(CART_STORAGE_KEY, JSON.stringify({ v: 2, lines }));
    expect(loadCart(storage)).toEqual([]);
  });
});

describe('resolveCart', () => {
  it('re-reads prices, flags gone and out lines, totals only available ones', () => {
    let s = add([], 'p-citrons', { quantity: 2 });
    s = add(s, 'p-lentilles', { weight: 500 });
    s = add(s, 'p-salade');
    s = add(s, 'p-disparu');
    s = cartReducer(s, { type: 'add', line: { kind: 'offer', id: 'o-panier-legumes', name: 'x' } });
    const r = resolveCart(s, DEMO_STOREFRONT);
    expect(r.map((l) => l.status)).toEqual(['ok', 'ok', 'out', 'missing', 'ok']);
    const t = cartTotals(r);
    expect(t.subtotal).toBe(2 * 450_000 + 3_150_000 + 6_500_000);
    expect(t.count).toBe(2 + 1 + 1);
    expect(t.estimated).toBe(true);
  });
});
