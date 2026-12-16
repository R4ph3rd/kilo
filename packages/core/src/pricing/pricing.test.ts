import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bps, type Bps } from '../quantity.js';
import { microsFromDecimal, type Micros } from '../money.js';
import {
  computePrice,
  costChange,
  costChangeProposes,
  costChangeProposesRounded,
  floorPriceTtc,
  isPriceAccepted,
  resolveRule,
  roundUpPrice,
  unitCost,
  type PriceInput,
} from './price.js';

interface RuleLevelJson {
  target_margin_rate: string;
  floor_margin_rate: string;
}
interface Vector {
  id: string;
  kind?: string;
  inputs: Record<string, string | undefined> & {
    rules?: { product: RuleLevelJson | null; category: RuleLevelJson | null; store: RuleLevelJson };
  };
  expected: Record<string, string | boolean | null | undefined>;
}

const vectors: Vector[] = JSON.parse(
  readFileSync(
    new URL('../../../../analytics/fixtures/pricing_vectors.json', import.meta.url),
    'utf8',
  ),
);

/** Exact decimal-string parsers (no floats). */
function scaled(s: string, decimals: number): number {
  const m = /^(\d+)(?:\.(\d*))?$/.exec(s);
  if (!m) throw new Error(`bad decimal ${s}`);
  const frac = (m[2] ?? '').padEnd(decimals, '0');
  if (frac.length > decimals && /[1-9]/.test(frac.slice(decimals)))
    throw new Error(`not exact ${s}`);
  return Number(BigInt(m[1]!) * 10n ** BigInt(decimals) + BigInt(frac.slice(0, decimals) || '0'));
}
const rate = (s: string): Bps => bps(scaled(s, 4));
const eur = (s: string): Micros => microsFromDecimal(s);

function toInput(v: Vector, target?: string): PriceInput {
  const i = v.inputs;
  return {
    parcelPriceHt: eur(i.parcel_price_ht!),
    approachBps: rate(i.approach_rate ?? '0'),
    netQty: scaled(i.net_qty!, 3),
    lossBps: rate(i.loss_rate ?? '0'),
    targetMarginBps: rate(target ?? i.target_margin_rate!),
    vatBps: rate(i.vat_rate!),
    stepMicros: eur(i.step!),
  };
}

describe('pricing vectors (shared with the Python reference)', () => {
  it('loads the shared cases (count not hard-coded beyond a floor)', () => {
    expect(vectors.length).toBeGreaterThanOrEqual(116);
  });
  for (const v of vectors.filter((x) => (x.kind ?? 'price') === 'price' || x.kind === 'rules')) {
    it(v.id, () => {
      let target = v.inputs.target_margin_rate;
      let floorRaw = v.inputs.floor_margin_rate;
      const e = v.expected;
      if (v.kind === 'rules') {
        const rl = v.inputs.rules!;
        const lv = (x: RuleLevelJson | null) =>
          x
            ? {
                targetMarginBps: rate(x.target_margin_rate),
                floorMarginBps: rate(x.floor_margin_rate),
              }
            : null;
        const store = {
          ...lv(rl.store)!,
          stepMicros: eur(v.inputs.step!),
        };
        const eff = resolveRule(lv(rl.product), lv(rl.category), store);
        expect(eff.source.target).toBe(e.rule_level);
        expect(eff.targetMarginBps).toBe(rate(e.rule_target_margin_rate as string));
        expect(eff.floorMarginBps).toBe(rate(e.rule_floor_margin_rate as string));
        target = e.rule_target_margin_rate as string;
        floorRaw = e.rule_floor_margin_rate as string;
      }
      const input = toInput(v, target);
      const r = computePrice(input);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.value.cost).toBe(eur(e.cost as string));
      expect(r.value.computedTtc).toBe(eur(e.computed_ttc as string));
      expect(r.value.roundedTtc).toBe(eur(e.rounded_ttc as string));
      expect(r.value.realMarginPpm).toBe(scaled(e.real_margin_rate as string, 6));
      expect(r.value.meetsTarget).toBe(true);
      expect(unitCost(input)).toEqual({ ok: true, value: r.value.cost });

      let floor: Micros | null = null;
      if (floorRaw !== undefined) {
        const f = floorPriceTtc({ ...input, floorMarginBps: rate(floorRaw) });
        expect(f.ok).toBe(true);
        if (!f.ok) return;
        floor = f.value;
        expect(f.value).toBe(
          e.floor_price_ttc == null ? undefined : eur(e.floor_price_ttc as string),
        );
      }
      if (v.inputs.proposed_price_ttc !== undefined && 'accepted' in e) {
        const accepted = isPriceAccepted(eur(v.inputs.proposed_price_ttc), floor);
        expect(accepted).toBe(e.accepted);
        if ('minimum_price_ttc' in e) {
          const min = e.minimum_price_ttc as string | null;
          expect(accepted ? null : floor === null ? null : floor).toBe(
            min === null ? null : eur(min),
          );
        }
      }
    });
  }
  for (const v of vectors.filter((x) => x.kind === 'cost_change')) {
    it(v.id, () => {
      const th = v.inputs.threshold === undefined ? undefined : scaled(v.inputs.threshold, 4);
      const r = costChange(eur(v.inputs.previous_cost!), eur(v.inputs.new_cost!), th);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.value.changePpm).toBe(scaled(v.expected.change_rate as string, 6));
      expect(r.value.direction).toBe(v.expected.direction);
      expect(r.value.propose).toBe(v.expected.propose);
    });
  }
  // Production uses the rounded rule: it must agree with every golden vector.
  for (const v of vectors.filter((x) => x.kind === 'cost_change')) {
    it(`${v.id} through costChangeProposesRounded`, () => {
      const th = v.inputs.threshold === undefined ? undefined : scaled(v.inputs.threshold, 4);
      const r = costChangeProposesRounded(
        eur(v.inputs.previous_cost!),
        eur(v.inputs.new_cost!),
        th,
      );
      expect(r).toEqual({ ok: true, value: v.expected.propose });
    });
  }
  it('every fixture kind is handled', () => {
    for (const v of vectors) expect(['price', 'rules', 'cost_change']).toContain(v.kind ?? 'price');
  });
});

describe('spec golden examples', () => {
  it('lentils: cost 3.88, computed 6.29, rounded 6.30, margin 35.1 %', () => {
    const r = computePrice({
      parcelPriceHt: eur('38.00'),
      approachBps: bps(0),
      netQty: 10_000,
      lossBps: bps(200),
      targetMarginBps: bps(3500),
      vatBps: bps(550),
      stepMicros: eur('0.05'),
    });
    expect(r.ok && r.value.roundedTtc).toBe(eur('6.30'));
    expect(r.ok && Math.round(r.value.cost / 10_000)).toBe(388);
    expect(r.ok && Math.round(r.value.computedTtc / 10_000)).toBe(629);
    expect(r.ok && Math.round(r.value.realMarginPpm / 1000)).toBe(351);
  });
  it('tomatoes: cost 2.61, computed 3.93, rounded 3.95, margin 30.3 %', () => {
    const r = computePrice({
      parcelPriceHt: eur('14.40'),
      approachBps: bps(0),
      netQty: 6_000,
      lossBps: bps(800),
      targetMarginBps: bps(3000),
      vatBps: bps(550),
      stepMicros: eur('0.05'),
    });
    expect(r.ok && r.value.roundedTtc).toBe(eur('3.95'));
    expect(r.ok && Math.round(r.value.cost / 10_000)).toBe(261);
    expect(r.ok && Math.round(r.value.computedTtc / 10_000)).toBe(393);
    expect(r.ok && Math.round(r.value.realMarginPpm / 1000)).toBe(303);
  });
});

describe('property: invariant 5', () => {
  it('rounded is a step multiple, >= computed, and margin >= target', () => {
    let a = 12345;
    const rnd = (lo: number, hi: number) => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return lo + Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (hi - lo + 1));
    };
    for (let n = 0; n < 3000; n++) {
      const input: PriceInput = {
        parcelPriceHt: (eur('0.01') + rnd(0, 500_000_000)) as Micros,
        approachBps: bps(rnd(0, 1500)),
        netQty: rnd(1, 50_000),
        lossBps: bps(rnd(0, 4000)),
        targetMarginBps: bps(rnd(0, 7000)),
        vatBps: bps([0, 550, 1000, 2000][rnd(0, 3)]!),
        stepMicros: [50_000, 100_000][rnd(0, 1)] as Micros,
      };
      const r = computePrice(input);
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(r.value.roundedTtc % input.stepMicros).toBe(0);
      expect(r.value.meetsTarget).toBe(true);
      // rounded >= exact computed; half-even computedTtc may exceed exact by < 1 micro
      expect(r.value.roundedTtc).toBeGreaterThanOrEqual(r.value.computedTtc - 1);
      expect(r.value.roundedTtc - r.value.computedTtc).toBeLessThan(input.stepMicros + 1);
      // rounded is the smallest such multiple
      const lower = r.value.roundedTtc - input.stepMicros;
      expect(lower).toBeLessThan(r.value.computedTtc + 1);
    }
  });
});

describe('errors and edge cases', () => {
  const base: PriceInput = {
    parcelPriceHt: eur('10'),
    approachBps: bps(0),
    netQty: 1000,
    lossBps: bps(0),
    targetMarginBps: bps(3000),
    vatBps: bps(550),
    stepMicros: eur('0.05'),
  };
  it('returns error codes, no exceptions', () => {
    expect(computePrice({ ...base, netQty: 0 })).toEqual({ ok: false, error: 'INVALID_QUANTITY' });
    expect(computePrice({ ...base, lossBps: bps(10_000) })).toEqual({
      ok: false,
      error: 'INVALID_RATE',
    });
    expect(computePrice({ ...base, targetMarginBps: bps(10_000) })).toEqual({
      ok: false,
      error: 'INVALID_RATE',
    });
    expect(computePrice({ ...base, stepMicros: 0 as Micros })).toEqual({
      ok: false,
      error: 'INVALID_STEP',
    });
    expect(roundUpPrice(eur('1'), 0 as Micros)).toEqual({ ok: false, error: 'INVALID_STEP' });
  });
  it('a price exactly on the step is not pushed up', () => {
    expect(roundUpPrice(eur('6.30'), eur('0.05'))).toEqual({ ok: true, value: eur('6.30') });
    expect(roundUpPrice(eur('6.301'), eur('0.05'))).toEqual({ ok: true, value: eur('6.35') });
  });
  it('floor hit refuses a price under the minimum', () => {
    const f = floorPriceTtc({ ...base, floorMarginBps: bps(2000) });
    expect(f.ok).toBe(true);
    if (f.ok) {
      expect(isPriceAccepted((f.value - 50_000) as Micros, f.value)).toBe(false);
      expect(isPriceAccepted(f.value, f.value)).toBe(true);
    }
  });
});

describe('resolveRule', () => {
  const store = { targetMarginBps: bps(3000), floorMarginBps: bps(1500), stepMicros: eur('0.05') };
  it('product over category over store, per field', () => {
    const r = resolveRule(
      { targetMarginBps: bps(4000) },
      { targetMarginBps: bps(3500), floorMarginBps: bps(2000) },
      store,
    );
    expect(r.targetMarginBps).toBe(4000);
    expect(r.floorMarginBps).toBe(2000);
    expect(r.stepMicros).toBe(eur('0.05'));
    expect(r.source).toEqual({ target: 'product', floor: 'category', step: 'store' });
  });
  it('falls back to store', () => {
    expect(resolveRule(null, undefined, store).source).toEqual({
      target: 'store',
      floor: 'store',
      step: 'store',
    });
  });
});

describe('costChangeProposes', () => {
  const c = eur('100');
  const p = (o: Micros, n: Micros) => costChangeProposes(o, n);
  it('exactly 3 % does not propose, above does', () => {
    expect(p(c, eur('103'))).toEqual({ ok: true, value: false });
    expect(p(c, eur('103.000001'))).toEqual({ ok: true, value: true });
    expect(p(c, eur('97'))).toEqual({ ok: true, value: false });
    expect(p(c, eur('96.999999'))).toEqual({ ok: true, value: true });
    expect(p(c, c)).toEqual({ ok: true, value: false });
  });
  it('previous cost 0 is an error code', () => {
    expect(p(0 as Micros, eur('1'))).toEqual({ ok: false, error: 'INVALID_PRICE' });
    expect(costChange(0 as Micros, 0 as Micros).ok).toBe(false);
  });
});

describe('overflow returns an error result', () => {
  const huge = {
    parcelPriceHt: Number.MAX_SAFE_INTEGER as Micros,
    approachBps: bps(0),
    netQty: 1,
    lossBps: bps(0),
    targetMarginBps: bps(3000),
    vatBps: bps(550),
    stepMicros: 50_000 as Micros,
  };
  it('unitCost, computePrice and floorPriceTtc do not throw', () => {
    expect(unitCost(huge)).toEqual({ ok: false, error: 'OVERFLOW' });
    expect(computePrice(huge)).toEqual({ ok: false, error: 'OVERFLOW' });
    expect(floorPriceTtc({ ...huge, floorMarginBps: bps(2000) })).toEqual({
      ok: false,
      error: 'OVERFLOW',
    });
  });
});

describe('costChangeProposesRounded (costs rounded to 1 micro)', () => {
  it('exactly +3 % with rounded costs does not propose, just above does', () => {
    // lentils, loss 2 %: 38.00 -> 39.14 (exactly +3 %) gives 3 877 551 -> 3 993 878
    expect(costChangeProposesRounded(3_877_551 as Micros, 3_993_878 as Micros)).toEqual({
      ok: true,
      value: false,
    });
    // 39.16 -> 39 160 000 / 9.8 = 3 995 918 micros; 3 995 000 is a little under it, still above 3 %
    expect(costChangeProposesRounded(3_877_551 as Micros, 3_995_000 as Micros)).toEqual({
      ok: true,
      value: true,
    });
  });
  it('keeps the exact rule on integer costs away from the rounding band', () => {
    expect(costChangeProposesRounded(100_000_000 as Micros, 103_000_000 as Micros)).toEqual({
      ok: true,
      value: false,
    });
    expect(costChangeProposesRounded(100_000_000 as Micros, 103_000_010 as Micros)).toEqual({
      ok: true,
      value: true,
    });
    expect(costChangeProposesRounded(0 as Micros, 1 as Micros).ok).toBe(false);
  });
  it('pins the edge of the 3 % tolerance at +1 and +2 micros (review R2-F2)', () => {
    // slack = diff - 1: +3 000 002 leaves 3 000 001, above 3 % of 100 000 000.5 = 3 000 000.015
    expect(costChangeProposesRounded(100_000_000 as Micros, 103_000_002 as Micros)).toEqual({
      ok: true,
      value: true,
    });
    // +3 000 001 leaves 3 000 000, not above
    expect(costChangeProposesRounded(100_000_000 as Micros, 103_000_001 as Micros)).toEqual({
      ok: true,
      value: false,
    });
    // the same edge downward
    expect(costChangeProposesRounded(100_000_000 as Micros, 96_999_998 as Micros)).toEqual({
      ok: true,
      value: true,
    });
    expect(costChangeProposesRounded(100_000_000 as Micros, 96_999_999 as Micros)).toEqual({
      ok: true,
      value: false,
    });
  });
});
