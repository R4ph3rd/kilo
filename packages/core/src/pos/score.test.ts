import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DYNAMIC_PARAMS,
  lowStock,
  scoreProducts,
  selectDynamic,
  validateDynamicParams,
  type ScoreInputs,
  type ScoreProductInput,
  type ScoreResult,
} from './score.js';

interface Vec {
  id: string;
  kind?: 'low_stock' | 'reason';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inputs: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  expected: any;
}
interface LowIn {
  id: string;
  stock_qty: string;
  low_stock_threshold?: string;
  daily_avg?: string;
  cover_days?: string;
}
const file = fileURLToPath(
  new URL('../../../../analytics/fixtures/scoring_vectors.json', import.meta.url),
);
const vectors = JSON.parse(readFileSync(file, 'utf8')) as Vec[];

describe('scoring golden vectors', () => {
  for (const v of vectors) {
    it(v.id, () => {
      if (v.kind === 'low_stock') {
        const got = (v.inputs.products as LowIn[]).map((p) => ({
          id: p.id,
          low_stock: lowStock(p.stock_qty, {
            thresholdQty: p.low_stock_threshold,
            dailyAvg: p.daily_avg,
            coverDays: p.cover_days,
          }),
        }));
        expect(got).toEqual(v.expected.low_stock);
        return;
      }
      if (v.kind === 'reason') {
        expect(selectDynamic(v.inputs as ScoreInputs)).toEqual(v.expected.tiles);
        return;
      }
      const r: ScoreResult = scoreProducts(v.inputs as ScoreInputs);
      expect(r.products).toEqual(v.expected.products);
      expect(r.dynamic).toEqual(v.expected.dynamic);
    });
  }
});

describe('low stock', () => {
  const stats = { thresholdQty: '5', dailyAvg: '8' };
  it('under threshold', () => expect(lowStock('4', { thresholdQty: '5' })).toBe(true));
  it('under one day of sales', () => expect(lowStock('7', stats)).toBe(true));
  it('enough', () => expect(lowStock('8', stats)).toBe(false));
  it('out of stock is not low stock', () => expect(lowStock('0', stats)).toBe(false));
  it('no stats', () => expect(lowStock('1', {})).toBe(false));
});

describe('params validation', () => {
  const p = DEFAULT_DYNAMIC_PARAMS;
  it('defaults valid', () => expect(validateDynamicParams(p)).toEqual([]));
  it('negative weight', () =>
    expect(
      validateDynamicParams({ ...p, weights: { pop: '1.2', arr: '-0.2', clr: '0' } }),
    ).not.toEqual([]));
  it('weights need not sum to 1', () =>
    expect(
      validateDynamicParams({ ...p, weights: { pop: '0.5', arr: '0.3', clr: '0.3' } }),
    ).toEqual([]));
  it('size out of range', () => {
    expect(validateDynamicParams({ ...p, zoneSize: 11 })).not.toEqual([]);
    expect(validateDynamicParams({ ...p, zoneSize: 19 })).not.toEqual([]);
    expect(validateDynamicParams({ ...p, zoneSize: 12 })).toEqual([]);
  });
  it('scoreProducts rejects invalid params', () =>
    expect(() =>
      scoreProducts({ store_history_days: 100, products: [] }, { ...p, zoneSize: 5 }),
    ).toThrow());
});

describe('reasons', () => {
  const base = {
    category: 'c',
    dlc_class: 'fresh' as const,
    qty_last_14: Array<string>(14).fill('0'),
  };
  it('dominant component', () => {
    const products: ScoreProductInput[] = [
      { ...base, id: 'seller', stock_qty: '5', qty_last_14: Array<string>(14).fill('9') },
      { ...base, id: 'new', stock_qty: '5', hours_since_delivery: '0' },
      { ...base, id: 'old', stock_qty: '5', days_to_dlc: '0' },
    ];
    const t = selectDynamic({ store_history_days: 100, products });
    const by = Object.fromEntries(t.map((x) => [x.id, x.reason]));
    expect(by).toEqual({ seller: 'top', new: 'new', old: 'expiring' });
  });
});

// ---------- properties (seeded, deterministic) ----------
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
function randomInputs(r: () => number): ScoreInputs {
  const n = 1 + Math.floor(r() * 40);
  const products: ScoreProductInput[] = [];
  for (let i = 0; i < n; i++) {
    products.push({
      id: `p${String(i).padStart(2, '0')}`,
      category: `c${Math.floor(r() * 3)}`,
      dlc_class: r() < 0.5 ? 'fresh' : 'dry',
      stock_qty: r() < 0.3 ? (r() < 0.5 ? '0' : '-1') : String(1 + Math.floor(r() * 20)),
      qty_last_14: Array.from({ length: 14 }, () => String(Math.floor(r() * 10))),
      hours_since_delivery: r() < 0.2 ? null : String(Math.floor(r() * 120)),
      days_to_dlc: r() < 0.3 ? null : String(Math.floor(r() * 14) - 2),
      weekday_avg: String(Math.floor(r() * 10)),
      daily_avg: String(Math.floor(r() * 10)),
    });
  }
  return { store_history_days: [5, 13, 14, 60, 200][Math.floor(r() * 5)]!, products };
}

describe('properties', () => {
  const stock = (i: ScoreInputs) => new Map(i.products.map((p) => [p.id, Number(p.stock_qty)]));
  it('out-of-stock products are never selected', () => {
    const r = rng(1);
    for (let k = 0; k < 200; k++) {
      const inp = randomInputs(r);
      const st = stock(inp);
      for (const t of selectDynamic(inp)) expect(st.get(t.id)).toBeGreaterThan(0);
    }
  });
  it('same inputs give the same selection', () => {
    const r = rng(2);
    for (let k = 0; k < 50; k++) {
      const inp = randomInputs(r);
      expect(selectDynamic(inp)).toEqual(selectDynamic(structuredClone(inp)));
    }
  });
  it('changing only the weights never selects an ineligible product', () => {
    const r = rng(3);
    for (let k = 0; k < 100; k++) {
      const inp = randomInputs(r);
      const a = Math.floor(r() * 11);
      const b = Math.floor(r() * (11 - a));
      const weights = {
        pop: (a / 10).toFixed(1),
        arr: (b / 10).toFixed(1),
        clr: ((10 - a - b) / 10).toFixed(1),
      };
      const st = stock(inp);
      for (const t of selectDynamic({ ...inp, weights })) expect(st.get(t.id)).toBeGreaterThan(0);
    }
  });
  it('size is capped by zoneSize', () => {
    const inp = randomInputs(rng(4));
    expect(
      selectDynamic(inp, { ...DEFAULT_DYNAMIC_PARAMS, zoneSize: 12 }).length,
    ).toBeLessThanOrEqual(12);
  });
});
