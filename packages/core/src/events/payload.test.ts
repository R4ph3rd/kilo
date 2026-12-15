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

describe('M2 payloads', () => {
  const line = {
    id: 'l1',
    productId: 'p',
    unit: 'kg',
    quantity: 500,
    unitPriceMicros: 1_000_000,
    priceSnapshotId: 's',
    vatBps: 550,
    totalMicros: 500_000,
    allocations: [],
    kind: 'weight',
    grossGrams: 600,
    tareGrams: 100,
    discountMicros: 0,
  };
  it('accepts cheque and new optional sale fields', () => {
    expect(
      validateEventPayload('sale.completed', {
        sale: {
          id: 's',
          at: 't',
          lines: [line],
          totalMicros: 500_000,
          payments: [{ method: 'cheque', amountMicros: 500_000 }],
          ticketNumber: 1,
          deviceId: 'd',
          businessDay: '2026-01-01',
          changeMicros: 0,
        },
      }),
    ).toBeUndefined();
  });
  it('rejects float money and unknown payment method', () => {
    expect(
      validateEventPayload('sale.completed', {
        sale: { id: 's', at: 't', lines: [], totalMicros: 1.5, payments: [] },
      }),
    ).toMatch(/integer/);
    expect(
      validateEventPayload('sale.completed', {
        sale: {
          id: 's',
          at: 't',
          lines: [],
          totalMicros: 1,
          payments: [{ method: 'bitcoin', amountMicros: 1 }],
        },
      }),
    ).toMatch(/one of/);
  });
  it('validates sale.abandoned, refunded and day.closed extras', () => {
    expect(
      validateEventPayload('sale.abandoned', {
        ticketId: 't',
        deviceId: 'd',
        businessDay: 'x',
        cashierId: null,
        lines: [line],
        totalMicros: 1,
        reason: null,
      }),
    ).toBeUndefined();
    expect(
      validateEventPayload('sale.abandoned', {
        ticketId: 't',
        deviceId: 'd',
        businessDay: 'x',
        cashierId: null,
        lines: [],
        totalMicros: 1.2,
        reason: null,
      }),
    ).toMatch(/integer/);
    expect(
      validateEventPayload('sale.refunded', {
        refundId: 'r',
        saleId: 's',
        lines: [],
        totalMicros: 1,
        method: 'cheque',
        businessDay: 'x',
        deviceId: 'd',
        restocked: ['l1'],
        vat: [{ vatBps: 550, baseHtMicros: 1, vatMicros: 1, ttcMicros: 2 }],
      }),
    ).toBeUndefined();
    expect(
      validateEventPayload('sale.refunded', {
        refundId: 'r',
        saleId: 's',
        lines: [],
        totalMicros: 1,
        method: 'x',
      }),
    ).toMatch(/one of/);
    expect(
      validateEventPayload('day.closed', {
        day: 'd',
        salesCount: 1,
        totalMicros: 1,
        headHash: 'h',
        countedCashMicros: 5,
        cashGapMicros: -2,
        deviceId: 'd',
      }),
    ).toBeUndefined();
    expect(
      validateEventPayload('day.closed', {
        day: 'd',
        salesCount: 1,
        totalMicros: 1,
        headHash: 'h',
        cashGapMicros: 0.5,
      }),
    ).toMatch(/integer/);
  });
});
