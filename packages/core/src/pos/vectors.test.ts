import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { priceLine, type DiscountSpec, type LineInput } from './line.js';
import { computeTicket, type PaymentInput } from './ticket.js';

interface VectorCase {
  id: string;
  lines: LineInput[];
  cancelledLineIndexes?: number[];
  discount?: DiscountSpec;
  payments?: PaymentInput[];
  expected: {
    lineTotalsMicros: number[] | null;
    discountMicros: number | null;
    totalMicros: number | null;
    vat: { vatBps: number; baseHtMicros: number; vatMicros: number; ttcMicros: number }[] | null;
    changeMicros: number | null;
    error: string | null;
  };
}

/** Same format as analytics/fixtures/checkout_vectors.json (see the M2 VECTORS.md). */
const OWN: VectorCase[] = [
  {
    id: 'own-all-kinds',
    lines: [
      { kind: 'unit', productId: 'p1', quantityMilli: 2000, unitPriceMicros: 1500000, vatBps: 550 },
      {
        kind: 'weight',
        productId: 'p2',
        grossGrams: 1234,
        tareGrams: 0,
        pricePerKgMicros: 3950000,
        vatBps: 550,
      },
      { kind: 'free', categoryId: 'c1', amountMicros: 2500000, vatBps: 2000 },
      { kind: 'label_price', productId: 'p3', amountMicros: 7990000, vatBps: 550 },
      {
        kind: 'label_weight',
        productId: 'p4',
        grams: 1250,
        pricePerKgMicros: 2990000,
        vatBps: 550,
      },
    ],
    payments: [{ method: 'cash', amountMicros: 30000000 }],
    expected: {
      lineTotalsMicros: [3000000, 4870000, 2500000, 7990000, 3740000],
      discountMicros: 0,
      totalMicros: 22100000,
      vat: [
        { vatBps: 550, baseHtMicros: 18578199, vatMicros: 1021801, ttcMicros: 19600000 },
        { vatBps: 2000, baseHtMicros: 2083333, vatMicros: 416667, ttcMicros: 2500000 },
      ],
      changeMicros: 7900000,
      error: null,
    },
  },
  {
    id: 'own-tare-exceeds-gross',
    lines: [
      {
        kind: 'weight',
        productId: 'p',
        grossGrams: 500,
        tareGrams: 600,
        pricePerKgMicros: 1000000,
        vatBps: 550,
      },
    ],
    expected: {
      lineTotalsMicros: null,
      discountMicros: null,
      totalMicros: null,
      vat: null,
      changeMicros: null,
      error: 'tare_exceeds_gross',
    },
  },
  {
    id: 'own-ticket-percent',
    lines: [{ kind: 'label_price', productId: 'p', amountMicros: 10000000, vatBps: 550 }],
    discount: { type: 'percent', bps: 1000 },
    payments: [{ method: 'card', amountMicros: 9000000 }],
    expected: {
      lineTotalsMicros: [10000000],
      discountMicros: 1000000,
      totalMicros: 9000000,
      vat: [{ vatBps: 550, baseHtMicros: 8530806, vatMicros: 469194, ttcMicros: 9000000 }],
      changeMicros: 0,
      error: null,
    },
  },
  {
    id: 'own-discount-exceeds-total',
    lines: [{ kind: 'label_price', productId: 'p', amountMicros: 10000000, vatBps: 550 }],
    discount: { type: 'amount', amountMicros: 20000000 },
    expected: {
      lineTotalsMicros: null,
      discountMicros: null,
      totalMicros: null,
      vat: null,
      changeMicros: null,
      error: 'discount_exceeds_total',
    },
  },
  {
    id: 'own-insufficient-payment',
    lines: [{ kind: 'label_price', productId: 'p', amountMicros: 10000000, vatBps: 550 }],
    payments: [{ method: 'cash', amountMicros: 9990000 }],
    expected: {
      lineTotalsMicros: null,
      discountMicros: null,
      totalMicros: null,
      vat: null,
      changeMicros: null,
      error: 'insufficient_payment',
    },
  },
  {
    id: 'own-cancelled-line',
    lines: [
      { kind: 'label_price', productId: 'a', amountMicros: 5000000, vatBps: 550 },
      { kind: 'label_price', productId: 'b', amountMicros: 3000000, vatBps: 550 },
    ],
    cancelledLineIndexes: [1],
    payments: [{ method: 'cash', amountMicros: 5000000 }],
    expected: {
      lineTotalsMicros: [5000000, 3000000],
      discountMicros: 0,
      totalMicros: 5000000,
      vat: [{ vatBps: 550, baseHtMicros: 4739336, vatMicros: 260664, ttcMicros: 5000000 }],
      changeMicros: 0,
      error: null,
    },
  },
  {
    id: 'own-discount-split-remainder-on-largest',
    lines: [
      { kind: 'label_price', productId: 'a', amountMicros: 10000000, vatBps: 550 },
      { kind: 'free', categoryId: 'c', amountMicros: 5000000, vatBps: 2000 },
    ],
    discount: { type: 'amount', amountMicros: 1000000 },
    payments: [{ method: 'cash', amountMicros: 20000000 }],
    expected: {
      lineTotalsMicros: [10000000, 5000000],
      discountMicros: 1000000,
      totalMicros: 14000000,
      vat: [
        { vatBps: 550, baseHtMicros: 8843602, vatMicros: 486398, ttcMicros: 9330000 },
        { vatBps: 2000, baseHtMicros: 3891667, vatMicros: 778333, ttcMicros: 4670000 },
      ],
      changeMicros: 6000000,
      error: null,
    },
  },
  {
    id: 'own-negative-amount',
    lines: [{ kind: 'label_price', productId: 'p', amountMicros: -1, vatBps: 550 }],
    expected: {
      lineTotalsMicros: null,
      discountMicros: null,
      totalMicros: null,
      vat: null,
      changeMicros: null,
      error: 'negative_amount',
    },
  },
  {
    id: 'own-card-overpayment-no-change',
    lines: [{ kind: 'label_price', productId: 'p', amountMicros: 5000000, vatBps: 550 }],
    payments: [{ method: 'card', amountMicros: 6000000 }],
    expected: {
      lineTotalsMicros: null,
      discountMicros: null,
      totalMicros: null,
      vat: null,
      changeMicros: null,
      error: 'overpayment_non_cash',
    },
  },
  {
    id: 'own-line-discount-percent',
    lines: [
      {
        kind: 'weight',
        productId: 'p',
        grossGrams: 1234,
        tareGrams: 0,
        pricePerKgMicros: 3950000,
        vatBps: 550,
        discount: { type: 'percent', bps: 1000 },
      },
    ],
    payments: [{ method: 'card', amountMicros: 4380000 }],
    expected: {
      lineTotalsMicros: [4380000],
      discountMicros: 0,
      totalMicros: 4380000,
      vat: [{ vatBps: 550, baseHtMicros: 4151659, vatMicros: 228341, ttcMicros: 4380000 }],
      changeMicros: 0,
      error: null,
    },
  },
];

function run(c: VectorCase): { error: string | null; totals?: ReturnType<typeof computeTicket> } {
  const priced = [];
  for (const l of c.lines) {
    const r = priceLine(l);
    if (!r.ok) return { error: r.error };
    priced.push(r.value);
  }
  const t = computeTicket({
    lines: priced,
    cancelledLineIndexes: c.cancelledLineIndexes,
    discount: c.discount,
    payments: c.payments,
  });
  return t.ok ? { error: null, totals: t } : { error: t.error };
}

function check(c: VectorCase) {
  const got = run(c);
  expect(got.error, c.id).toBe(c.expected.error);
  if (c.expected.error !== null) return;
  const t = got.totals;
  if (!t || !t.ok) throw new Error('unreachable');
  const v = t.value;
  if (c.expected.lineTotalsMicros) expect(v.lineTotalsMicros).toEqual(c.expected.lineTotalsMicros);
  if (c.expected.discountMicros !== null) expect(v.discountMicros).toBe(c.expected.discountMicros);
  if (c.expected.totalMicros !== null) expect(v.totalMicros).toBe(c.expected.totalMicros);
  if (c.expected.vat) expect(v.vat).toEqual(c.expected.vat);
  if (c.expected.changeMicros !== null) expect(v.changeMicros).toBe(c.expected.changeMicros);
}

describe('checkout vectors (own cases, VECTORS.md format)', () => {
  for (const c of OWN) it(c.id, () => check(c));
});

const fixturePath = fileURLToPath(
  new URL('../../../../analytics/fixtures/checkout_vectors.json', import.meta.url),
);
describe('checkout vectors (analytics fixture)', () => {
  if (!existsSync(fixturePath)) {
    it.skip('analytics/fixtures/checkout_vectors.json not present yet (K-ANA-003)', () => {});
    return;
  }
  const fx = JSON.parse(readFileSync(fixturePath, 'utf8')) as { cases: VectorCase[] };
  for (const c of fx.cases) it(c.id, () => check(c));
});
