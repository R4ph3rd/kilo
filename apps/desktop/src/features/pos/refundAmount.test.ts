import { describe, expect, it } from 'vitest';
import type { RefundableLine } from '@kilo/db';
import { refundAmountOf } from './ReturnsScreen';

const line = (over: Partial<RefundableLine> = {}): RefundableLine => ({
  saleLineId: 'l1',
  productId: 'p1',
  kind: 'unit',
  soldQuantity: 3000,
  refundedQuantity: 0,
  remainingQuantity: 3000,
  paidTotalMicros: 10_000_000,
  remainingPaidMicros: 10_000_000,
  ...over,
});

describe('refundAmountOf (what computeRefund records)', () => {
  it('2 of 3 pieces paid 10,00 EUR is 6,67 EUR, not 6,66', () => {
    expect(refundAmountOf(line(), 2)).toBe(6_670_000);
  });
  it('the whole remaining quantity returns exactly the remaining paid amount', () => {
    expect(refundAmountOf(line(), 3)).toBe(10_000_000);
  });
  it('accounts for an earlier refund', () => {
    const l = line({
      refundedQuantity: 1000,
      remainingQuantity: 2000,
      remainingPaidMicros: 6_660_000,
    });
    expect(refundAmountOf(l, 2)).toBe(6_660_000);
  });
  it('is 0 for an empty selection', () => {
    expect(refundAmountOf(line(), 0)).toBe(0);
  });
});
