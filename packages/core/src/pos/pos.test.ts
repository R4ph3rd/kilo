import { describe, expect, it } from 'vitest';
import { allocateFefo, drawOrder, type LotStock } from './allocate.js';
import { computeZ } from './closing.js';
import { labelPriceGrams } from './label.js';
import { priceLine } from './line.js';
import { paidLineTotals, refundUnits } from './paid.js';
import { computeRefund } from './refund.js';
import { computeTicket } from './ticket.js';

/** Small deterministic PRNG (mulberry32) for property tests, no extra dependency. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

describe('priceLine weight (invariant 4)', () => {
  it('net + tare = gross and the input is not mutated (property)', () => {
    const r = rng(1);
    for (let i = 0; i < 500; i++) {
      const gross = int(r, 1, 30000);
      const tare = int(r, 0, gross);
      const input = Object.freeze({
        kind: 'weight' as const,
        productId: 'p',
        grossGrams: gross,
        tareGrams: tare,
        pricePerKgMicros: int(r, 0, 80_000_000),
        vatBps: 550,
      });
      const res = priceLine(input);
      expect(res.ok).toBe(true);
      if (!res.ok) continue;
      expect(res.value.grossGrams).toBe(gross);
      expect(res.value.tareGrams).toBe(tare);
      expect((res.value.netGrams as number) + tare).toBe(gross);
      expect(res.value.totalMicros % 10_000).toBe(0);
    }
  });
  it('rounds half up to the cent', () => {
    // 1 g at 5 EUR/kg = 0.005 EUR = exactly half cent -> up.
    const res = priceLine({
      kind: 'weight',
      productId: 'p',
      grossGrams: 1,
      tareGrams: 0,
      pricePerKgMicros: 5_000_000,
      vatBps: 550,
    });
    expect(res.ok && res.value.totalMicros).toBe(10_000);
  });
  it('rejects tare above gross', () => {
    const res = priceLine({
      kind: 'weight',
      productId: 'p',
      grossGrams: 10,
      tareGrams: 11,
      pricePerKgMicros: 1,
      vatBps: 550,
    });
    expect(res).toEqual({ ok: false, error: 'tare_exceeds_gross' });
  });
});

const lot = (
  lotId: string,
  expiry: string | null,
  receivedAt: string,
  available: number,
  lastFilledAt?: string,
): LotStock => ({
  lotId,
  expiry,
  receivedAt,
  available,
  lastFilledAt,
});

describe('allocateFefo', () => {
  it('earliest expiry first, then oldest reception, null expiry last', () => {
    const lots = [
      lot('c', null, '2026-01-01', 10),
      lot('b', '2026-03-01', '2026-02-02', 10),
      lot('a', '2026-03-01', '2026-02-01', 10),
      lot('d', '2026-02-01', '2026-02-05', 10),
    ];
    expect(drawOrder(lots).map((l) => l.lotId)).toEqual(['d', 'a', 'b', 'c']);
    const r = allocateFefo({ quantity: 15, lots });
    expect(r.ok && r.value.allocations).toEqual([
      { lotId: 'd', quantity: 10 },
      { lotId: 'a', quantity: 5 },
    ]);
  });
  it('bulk bin draws from the latest fill first (invariant 6)', () => {
    const lots = [
      lot('old', '2026-02-01', '2026-01-01', 100, '2026-01-05T08:00:00Z'),
      lot('new', '2026-06-01', '2026-01-10', 100, '2026-01-12T08:00:00Z'),
    ];
    const r = allocateFefo({ quantity: 130, lots, fromBulkBin: true });
    expect(r.ok && r.value.allocations).toEqual([
      { lotId: 'new', quantity: 100 },
      { lotId: 'old', quantity: 30 },
    ]);
  });
  it('shortfall goes to the last lot in order, flagged oversold', () => {
    const lots = [lot('a', '2026-02-01', '2026-01-01', 5), lot('b', '2026-03-01', '2026-01-01', 5)];
    const r = allocateFefo({ quantity: 14, lots });
    expect(r.ok && r.value).toEqual({
      allocations: [
        { lotId: 'a', quantity: 5 },
        { lotId: 'b', quantity: 9, oversold: true },
      ],
      oversoldQuantity: 4,
      oversold: true,
    });
  });
  it('bulk bin shortfall goes to the lot of the latest fill, flagged oversold (F4)', () => {
    const lots = [
      lot('riz1', '2026-02-01', '2026-01-01', 1000, '2026-01-05T08:00:00Z'),
      lot('riz2', '2026-06-01', '2026-01-10', 1000, '2026-01-12T08:00:00Z'),
    ];
    const r = allocateFefo({ quantity: 3000, lots, fromBulkBin: true });
    expect(r.ok && r.value).toEqual({
      allocations: [
        { lotId: 'riz2', quantity: 2000, oversold: true },
        { lotId: 'riz1', quantity: 1000 },
      ],
      oversoldQuantity: 1000,
      oversold: true,
    });
  });
  it('errors as codes', () => {
    expect(allocateFefo({ quantity: 0, lots: [lot('a', null, 'x', 1)] })).toEqual({
      ok: false,
      error: 'invalid_quantity',
    });
    expect(allocateFefo({ quantity: 1, lots: [] })).toEqual({ ok: false, error: 'no_lots' });
  });
  it('conserves quantity and does not mutate input (property)', () => {
    const r = rng(7);
    for (let i = 0; i < 500; i++) {
      const n = int(r, 1, 6);
      const lots: LotStock[] = Array.from({ length: n }, (_, k) =>
        lot(
          `l${k}`,
          r() < 0.2 ? null : `2026-0${int(r, 1, 9)}-0${int(r, 1, 9)}`,
          `2026-01-0${int(r, 1, 9)}`,
          int(r, -5, 500),
          r() < 0.5 ? `2026-01-0${int(r, 1, 9)}` : undefined,
        ),
      );
      const snapshot = JSON.stringify(lots);
      const quantity = int(r, 1, 2000);
      const res = allocateFefo({ quantity, lots, fromBulkBin: r() < 0.5 });
      expect(res.ok).toBe(true);
      if (!res.ok) continue;
      const sum = res.value.allocations.reduce((a, x) => a + x.quantity, 0);
      expect(sum).toBe(quantity);
      expect(JSON.stringify(lots)).toBe(snapshot);
      const ids = res.value.allocations.map((x) => x.lotId);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('computeRefund', () => {
  const sold = [{ saleLineId: 'l1', quantity: 3000, paidTotalMicros: 10_000_000 }];
  it('pro rata, half up to the cent', () => {
    const r = computeRefund(sold, [], [{ saleLineId: 'l1', quantity: 1000 }]);
    // 10 EUR / 3 = 3.3333 -> 3.33
    expect(r.ok && r.value.totalMicros).toBe(3_330_000);
  });
  it('subtracts earlier refunds and refunds the exact remainder last', () => {
    const earlier = [
      { saleLineId: 'l1', quantity: 1000, amountMicros: 3_330_000 },
      { saleLineId: 'l1', quantity: 1000, amountMicros: 3_330_000 },
    ];
    const r = computeRefund(sold, earlier, [{ saleLineId: 'l1', quantity: 1000 }]);
    expect(r.ok && r.value.totalMicros).toBe(3_340_000);
    expect(computeRefund(sold, earlier, [{ saleLineId: 'l1', quantity: 1001 }])).toEqual({
      ok: false,
      error: 'quantity_exceeds_sold',
    });
  });
  it('error codes', () => {
    expect(computeRefund(sold, [], [])).toEqual({ ok: false, error: 'empty_refund' });
    expect(computeRefund(sold, [], [{ saleLineId: 'zz', quantity: 1 }])).toEqual({
      ok: false,
      error: 'unknown_line',
    });
    expect(computeRefund(sold, [], [{ saleLineId: 'l1', quantity: 0 }])).toEqual({
      ok: false,
      error: 'invalid_quantity',
    });
  });
});

describe('computeZ', () => {
  it('totals per method and VAT, cash expected', () => {
    const z = computeZ({
      openingFloatMicros: 100_000_000,
      sales: [
        {
          totalMicros: 22_100_000,
          payments: [{ method: 'cash', amountMicros: 30_000_000 }],
          changeMicros: 7_900_000,
          vat: [
            { vatBps: 550, baseHtMicros: 20_948_000, vatMicros: 1_152_000, ttcMicros: 22_100_000 },
          ],
        },
        {
          totalMicros: 9_000_000,
          payments: [{ method: 'card', amountMicros: 9_000_000 }],
          vat: [{ vatBps: 550, baseHtMicros: 8_530_806, vatMicros: 469_194, ttcMicros: 9_000_000 }],
          cancelledLines: [{}],
        },
      ],
      refunds: [
        {
          totalMicros: 2_000_000,
          method: 'cash',
          vat: [{ vatBps: 550, baseHtMicros: 1_895_735, vatMicros: 104_265, ttcMicros: 2_000_000 }],
        },
      ],
      abandonedCount: 2,
    });
    expect(z.salesCount).toBe(2);
    expect(z.refundsCount).toBe(1);
    expect(z.abandonedCount).toBe(2);
    expect(z.cancelledLinesCount).toBe(1);
    expect(z.salesTotalMicros).toBe(31_100_000);
    expect(z.netTotalMicros).toBe(29_100_000);
    expect(z.byMethod).toEqual([
      { method: 'cash', salesMicros: 22_100_000, refundsMicros: 2_000_000, netMicros: 20_100_000 },
      { method: 'card', salesMicros: 9_000_000, refundsMicros: 0, netMicros: 9_000_000 },
    ]);
    expect(z.byVat).toEqual([
      { vatBps: 550, baseHtMicros: 27_583_071, vatMicros: 1_516_929, ttcMicros: 29_100_000 },
    ]);
    expect(z.cashExpectedMicros).toBe(100_000_000 + 22_100_000 - 2_000_000);
  });
});

describe('paidLineTotals', () => {
  it('returns line totals when there is no ticket discount', () => {
    expect(
      paidLineTotals(
        [
          { totalMicros: 1_000_000, vatBps: 550 },
          { totalMicros: 500_000, vatBps: 2000 },
        ],
        [
          { vatBps: 550, ttcMicros: 1_000_000 },
          { vatBps: 2000, ttcMicros: 500_000 },
        ],
      ),
    ).toEqual([1_000_000, 500_000]);
  });
  it('spreads the rate share pro rata, leftover cents on the largest line (last on ties)', () => {
    // 3 equal lines, 10 cents of discount: 3 cents each, 1 left over goes to the last line.
    const r = paidLineTotals(
      [
        { totalMicros: 1_000_000, vatBps: 550 },
        { totalMicros: 1_000_000, vatBps: 550 },
        { totalMicros: 1_000_000, vatBps: 550 },
      ],
      [{ vatBps: 550, ttcMicros: 2_900_000 }],
    );
    expect(r).toEqual([970_000, 970_000, 960_000]);
    expect(r.reduce((a, b) => a + b, 0)).toBe(2_900_000);
  });
  it('maps refund units', () => {
    expect(refundUnits({ kind: 'free', quantity: 1000 })).toBe(1);
    expect(refundUnits({ kind: 'label_price', quantity: 1000 })).toBe(1);
    expect(refundUnits({ kind: 'weight', quantity: 525 })).toBe(525);
    expect(refundUnits({ quantity: 2000 })).toBe(2000);
  });
});

describe('F7 guards', () => {
  const base = { kind: 'free', categoryId: 'c', vatBps: 550, amountMicros: 1_000_000 } as const;
  it('rejects sub-cent amounts, VAT above 100 percent', () => {
    expect(priceLine({ ...base, amountMicros: 1_005_000 })).toEqual({
      ok: false,
      error: 'invalid_amount',
    });
    expect(priceLine({ ...base, vatBps: 99_999 })).toEqual({ ok: false, error: 'invalid_vat' });
    expect(priceLine({ ...base, discount: { type: 'amount', amountMicros: 5_000 } })).toEqual({
      ok: false,
      error: 'invalid_discount',
    });
  });
  it('rejects a sub-cent ticket discount', () => {
    const l = priceLine({ ...base, amountMicros: 9_990_000 });
    if (!l.ok) throw new Error('line');
    const r = computeTicket({
      lines: [l.value],
      discount: { type: 'amount', amountMicros: 1_005_000 },
      payments: [{ method: 'cash', amountMicros: 1_000_000 }],
    } as never);
    expect(r).toEqual({ ok: false, error: 'invalid_discount' });
  });
});

describe('labelPriceGrams', () => {
  it.each([
    [1_200_000, 4_000_000, 300],
    [1_000_000, 3_000_000, 333],
    [2_000_000, 3_000_000, 667],
    [2_000, 4_000_000, 1], // 0.5 g rounds half up
    [1_999, 4_000_000, 0],
    [0, 4_000_000, 0],
  ])('amount %i at %i per kg gives %i g', (a, p, g) => {
    expect(labelPriceGrams(a, p)).toBe(g);
  });
  it('returns null without a usable price', () => {
    expect(labelPriceGrams(1_000_000, null)).toBeNull();
    expect(labelPriceGrams(1_000_000, 0)).toBeNull();
    expect(labelPriceGrams(-1, 4_000_000)).toBeNull();
  });
});
