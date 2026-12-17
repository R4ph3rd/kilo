import { describe, expect, it } from 'vitest';
import { decodeBagTares, isBagTareGrams } from './bag-tares.js';
import { validateEventPayload } from '../events/payload.js';

describe('bag tares', () => {
  it('defaults, reads valid values, ignores invalid ones', () => {
    expect(decodeBagTares(() => undefined)).toEqual({ kraftGrams: 8, plasticGrams: 3 });
    const m: Record<string, unknown> = { 'tare:bag_kraft': 15, 'tare:bag_plastic': 999 };
    expect(decodeBagTares((k) => m[k] as never)).toEqual({ kraftGrams: 15, plasticGrams: 3 });
  });
  it('validates 0..200 integers', () => {
    expect([0, 200].every(isBagTareGrams)).toBe(true);
    expect([-1, 201, 2.5, '5', null].some(isBagTareGrams)).toBe(false);
  });
  it('guards the sale.recovered payload', () => {
    const ok = {
      abandonedTicketId: 'a',
      ticketId: 'b',
      deviceId: 'D',
      businessDay: '2026-03-10',
      priceChangedProductIds: [],
    };
    expect(validateEventPayload('sale.recovered', ok)).toBeUndefined();
    expect(validateEventPayload('sale.recovered', { ...ok, ticketId: 3 })).not.toBeUndefined();
  });
});
