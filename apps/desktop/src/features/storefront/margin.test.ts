import { describe, expect, it } from 'vitest';
import {
  basketBelowTarget,
  basketRegularMicros,
  lineRegularMicros,
  percentMarginWarnings,
  savingPercent,
  type MarginBasis,
} from './margin';

const basis = (over: Partial<MarginBasis> & { productId: string }): MarginBasis => ({
  name: over.productId,
  saleUnit: 'piece',
  vatBps: 550,
  costMicros: 1_000_000,
  unitPriceMicros: 2_000_000,
  targetMarginBps: 3000,
  stepMicros: 50_000,
  ...over,
});
const map = (...b: MarginBasis[]) => new Map(b.map((x) => [x.productId, x]));

describe('basket regular price and saving', () => {
  it('prices a quantity in grams or milli-units', () => {
    expect(lineRegularMicros(4_000_000, 500)).toBe(2_000_000);
    expect(lineRegularMicros(2_500_000, 3000)).toBe(7_500_000);
  });
  it('sums the items, null when one has no price', () => {
    const b = map(
      basis({ productId: 'a', unitPriceMicros: 2_500_000 }),
      basis({ productId: 'b', unitPriceMicros: null }),
    );
    expect(basketRegularMicros([{ productId: 'a', quantity: 2000 }], b)).toBe(5_000_000);
    expect(
      basketRegularMicros(
        [
          { productId: 'a', quantity: 1000 },
          { productId: 'b', quantity: 1000 },
        ],
        b,
      ),
    ).toBeNull();
  });
  it('rounds the saving down and never goes negative', () => {
    expect(savingPercent(7_500_000, 6_000_000)).toBe(20);
    expect(savingPercent(3_000_000, 2_000_000)).toBe(33);
    expect(savingPercent(3_000_000, 3_500_000)).toBe(0);
    expect(savingPercent(0, 0)).toBe(0);
  });
});

describe('margin warnings', () => {
  // price 2,00 TTC at 5,5 % VAT = 1,8957 HT, cost 1,00: margin 47 %, target 30 %.
  const a = basis({ productId: 'a' });
  it('percent: warns only the products pushed under their target', () => {
    const b = map(a, basis({ productId: 'b', costMicros: 1_700_000 }));
    expect(percentMarginWarnings(['a', 'b'], 1000, b)).toEqual(['b']);
    expect(percentMarginWarnings(['a', 'b'], 5000, b)).toEqual(['a', 'b']);
    expect(percentMarginWarnings(['a'], 1000, b)).toEqual([]);
  });
  it('percent: ignores products without a cost or a price', () => {
    const b = map(
      basis({ productId: 'a', costMicros: 0 }),
      basis({ productId: 'b', unitPriceMicros: null }),
    );
    expect(percentMarginWarnings(['a', 'b', 'zzz'], 9000, b)).toEqual([]);
  });
  it('basket: warns just under the target, not above', () => {
    const b = map(a);
    const items = [{ productId: 'a', quantity: 3000 }]; // regular 6,00, cost 3,00
    expect(basketBelowTarget(items, 6_000_000, b)).toBe(false);
    expect(basketBelowTarget(items, 4_500_000, b)).toBe(true); // HT 4,265: 29,7 %
    expect(basketBelowTarget(items, 4_600_000, b)).toBe(false); // HT 4,360: 31,2 %
  });
  it('basket: exact boundary at the target margin', () => {
    // price 4,00 TTC: HT 3,7915, cost 3,00 -> 20,9 % < 30 %: warn. 5,00: HT 4,739 -> 36,7 %: fine.
    const items = [{ productId: 'a', quantity: 3000 }];
    expect(basketBelowTarget(items, 4_000_000, map(a))).toBe(true);
    expect(basketBelowTarget(items, 5_000_000, map(a))).toBe(false);
    expect(basketBelowTarget(items, 1_000_000, map(basis({ productId: 'a', costMicros: 0 })))).toBe(
      false,
    );
    expect(basketBelowTarget([], 1_000_000, map(a))).toBe(false);
  });
});
