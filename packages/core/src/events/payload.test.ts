import { describe, expect, it } from 'vitest';
import { KILO_EVENT_TYPES, validateEventPayload, validateEventShape } from '../index.js';

const H = 'a'.repeat(64);
const envelope = (type: string, payload: unknown) => ({
  id: 'e1',
  storeId: 'S',
  deviceId: 'D',
  seq: 1,
  at: '2026-01-01T00:00:00.000Z',
  actor: 'u',
  type,
  payload,
  prevHash: H,
  hash: H,
});

describe('validateEventPayload', () => {
  it.each(KILO_EVENT_TYPES.map((t) => [t]))('rejects an empty payload for %s', (type) => {
    expect(validateEventPayload(type, {})).toMatch(new RegExp(`invalid ${type} payload`));
    expect(validateEventShape(envelope(type, {}))).toBeTruthy();
  });

  it('rejects non-object payloads and unknown types', () => {
    expect(validateEventPayload('lot.created', null)).toBeTruthy();
    expect(validateEventPayload('lot.created', [])).toBeTruthy();
    expect(validateEventPayload('nope', {})).toBe('unknown type');
  });

  it('accepts valid payloads and requires integers for money and quantities', () => {
    const moved = {
      lotId: 'l',
      productId: 'p',
      quantity: -500,
      reason: 'sale',
      refId: null,
    };
    expect(validateEventPayload('stock.moved', moved)).toBeUndefined();
    expect(validateEventPayload('stock.moved', { ...moved, quantity: 1.5 })).toBeTruthy();
    expect(validateEventPayload('stock.moved', { ...moved, quantity: '5' })).toBeTruthy();
    expect(validateEventPayload('stock.moved', { ...moved, lotId: '' })).toBeTruthy();
    const price = {
      supplierProductId: 's',
      purchasePriceHtMicros: 1_000_000,
      previousMicros: 0,
      deliveryId: null,
    };
    expect(validateEventPayload('supplier_product.price_updated', price)).toBeUndefined();
    expect(
      validateEventPayload('supplier_product.price_updated', {
        ...price,
        purchasePriceHtMicros: 0.1,
      }),
    ).toBeTruthy();
  });
});
