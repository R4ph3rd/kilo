import { describe, expect, it } from 'vitest';
import { validateEventPayload } from '../events/payload.js';
import { effectiveHolds, type CodeHold } from './codes.js';
import { decodeScan } from './decode.js';
import { matchScan, type MatchContext } from './match.js';

const at = (s: number) => ({ at: `2026-01-01T00:00:0${s}.000Z`, eventId: `e${s}` });
const hold = (productId: string, s: number, reassignment = false, supplierId = 'S1') => ({
  supplierId,
  identity: 'QR',
  productId,
  claim: at(s),
  reassignment,
});
const products = (holds: CodeHold[]) => effectiveHolds(holds).map((h) => h.productId);

describe('effectiveHolds', () => {
  it('keeps every claim when nothing was corrected', () => {
    expect(products([hold('A', 1), hold('B', 2)])).toEqual(['A', 'B']);
  });

  it('lets a reassignment beat claims of other products, earlier or later', () => {
    expect(products([hold('A', 1), hold('B', 2, true), hold('C', 3)])).toEqual(['B']);
  });

  it('keeps other claims of the target product', () => {
    expect(products([hold('A', 1), hold('B', 2), hold('B', 3, true)])).toEqual(['B', 'B']);
  });

  it('takes the latest reassignment in any order, by time then event id', () => {
    const b = hold('B', 2, true);
    const c = hold('C', 3, true);
    expect(products([b, c])).toEqual(['C']);
    expect(products([c, b])).toEqual(['C']);
    const tie = { ...hold('D', 3, true), claim: { at: at(3).at, eventId: 'e9' } };
    expect(products([tie, c])).toEqual(['D']);
  });

  it('is scoped to one supplier', () => {
    expect(products([hold('A', 1, false, 'S2'), hold('B', 2, true)])).toEqual(['A', 'B']);
  });
});

describe('matchScan after a correction', () => {
  const ctx: MatchContext = {
    supplierId: 'S2',
    aliases: [
      {
        code: '04006381333931',
        supplierProductId: 'right',
        supplierId: 'S1',
        claim: at(2),
        reassigned: true,
      },
    ],
    supplierProducts: [{ id: 'right', supplierId: 'S1', productId: 'P2', gtin: null }],
    products: [{ id: 'P2' }],
  };

  it('offers the corrected product to another supplier scanning the GTIN', () => {
    expect(matchScan(decodeScan('4006381333931'), ctx)).toMatchObject({
      step: 'gtin-other-supplier',
      productId: 'P2',
      sourceSupplierProductIds: ['right'],
      requiresConfirmation: true,
    });
  });
});

describe('code_alias.reassigned payload', () => {
  const good = {
    supplierId: 's',
    key: 'QR',
    fromSupplierProductId: 'a',
    toSupplierProductId: 'b',
    reason: null,
  };

  it('accepts the documented shape only', () => {
    expect(validateEventPayload('code_alias.reassigned', good)).toBeUndefined();
    for (const bad of [
      { ...good, key: '' },
      { ...good, extra: 1 },
      { ...good, reason: 3 },
    ])
      expect(validateEventPayload('code_alias.reassigned', bad)).toBeDefined();
  });
});
