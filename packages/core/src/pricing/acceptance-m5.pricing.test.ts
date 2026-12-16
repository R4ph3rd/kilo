// K-PLT-061, AC4: the golden pricing vectors are wide enough (counts and kinds) and all pass in core.
// The fixture is read as is; no vector is edited. The per-vector checks live in pricing.test.ts
// (same file, same loader): this test asserts the coverage and re-runs every price case.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bps } from '../quantity.js';
import { microsFromDecimal } from '../money.js';
import { computePrice } from './price.js';

interface Vector {
  id: string;
  kind?: string;
  inputs: Record<string, unknown>;
  expected: Record<string, unknown>;
}
const vectors: Vector[] = JSON.parse(
  readFileSync(
    new URL('../../../../analytics/fixtures/pricing_vectors.json', import.meta.url),
    'utf8',
  ),
);
const isPrice = (v: Vector) => (v.kind ?? 'price') === 'price' && 'parcel_price_ht' in v.inputs;
const scaled = (s: string, d: number): number => {
  const [i, f = ''] = s.split('.');
  return Number(BigInt(i!) * 10n ** BigInt(d) + BigInt(f.padEnd(d, '0').slice(0, d) || '0'));
};

describe('M5 acceptance, pricing', () => {
  it('AC4 pricing non-regression: at least 50 price cases with rounding, zero loss and VAT change, all passing', () => {
    const price = vectors.filter(isPrice);
    expect(price.length).toBeGreaterThanOrEqual(50);

    // kinds present in the fixture
    const kinds = new Set(vectors.map((v) => v.kind ?? 'price'));
    for (const k of ['price', 'rules', 'cost_change']) expect(kinds.has(k), `kind ${k}`).toBe(true);

    // rounding: step 0.05 and 0.10 both used, and the rounded price differs from the computed one
    const steps = new Set(price.map((v) => v.inputs.step));
    expect(steps.has('0.05')).toBe(true);
    expect(steps.has('0.10')).toBe(true);
    const rounded = price.filter((v) => v.expected.rounded_ttc !== v.expected.computed_ttc);
    expect(rounded.length).toBeGreaterThanOrEqual(10);

    // zero loss
    const zeroLoss = price.filter((v) => scaled(String(v.inputs.loss_rate ?? '0'), 6) === 0);
    expect(zeroLoss.length).toBeGreaterThanOrEqual(3);

    // VAT change: several VAT rates are covered, the same cost and margin priced at two rates
    const vats = new Set(price.map((v) => v.inputs.vat_rate));
    expect(vats.size).toBeGreaterThanOrEqual(2);
    expect(vats.has('0.055')).toBe(true);
    const byCostMargin = new Map<string, Set<unknown>>();
    for (const v of price) {
      const key = [
        v.inputs.parcel_price_ht,
        v.inputs.net_qty,
        v.inputs.loss_rate,
        v.inputs.target_margin_rate,
      ].join('|');
      (byCostMargin.get(key) ?? byCostMargin.set(key, new Set()).get(key)!).add(v.inputs.vat_rate);
    }
    expect(
      [...byCostMargin.values()].some((s) => s.size >= 2),
      'a VAT change on one cost',
    ).toBe(true);
    expect(
      vectors.some((v) => /vat/i.test(`${v.id} ${(v as { rationale?: string }).rationale ?? ''}`)),
    ).toBe(true);

    // every price case passes (cost, computed, rounded price, real margin >= target)
    let passed = 0;
    for (const v of price) {
      const i = v.inputs as Record<string, string | undefined>;
      const r = computePrice({
        parcelPriceHt: microsFromDecimal(i.parcel_price_ht!),
        approachBps: bps(scaled(i.approach_rate ?? '0', 4)),
        netQty: scaled(i.net_qty!, 3),
        lossBps: bps(scaled(i.loss_rate ?? '0', 4)),
        targetMarginBps: bps(scaled(i.target_margin_rate!, 4)),
        vatBps: bps(scaled(i.vat_rate!, 4)),
        stepMicros: microsFromDecimal(i.step!),
      });
      expect(r.ok, v.id).toBe(true);
      if (!r.ok) continue;
      expect(r.value.cost, v.id).toBe(microsFromDecimal(v.expected.cost as string));
      expect(r.value.computedTtc, v.id).toBe(microsFromDecimal(v.expected.computed_ttc as string));
      expect(r.value.roundedTtc, v.id).toBe(microsFromDecimal(v.expected.rounded_ttc as string));
      expect(r.value.meetsTarget, v.id).toBe(true);
      passed++;
    }
    expect(passed).toBe(price.length);
  });
});
