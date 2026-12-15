// Price engine (invariant 5). Pure, integer-only: BigInt rationals, no floats.
//
// Formulas (docs/modules/pricing-labels.md), rates in basis points (every fixture
// rate is a multiple of 0.01 %, so bps is exact; no finer unit is needed):
//   C      = P * (1 + f) / (Q * (1 - p))     micro-EUR per kg (or per unit)
//   PV_HT  = C / (1 - m)
//   PV_TTC = PV_HT * (1 + t)
// The exact rational is kept to the end. Only these roundings happen, like the
// Python reference: cost and computed TTC to 1 micro (half-even, display only),
// rounded TTC UP to the step on the exact value, real margin to 1 ppm (half-even).
import { divRound, fromBigInt as fromBigIntRaw, type Micros } from '../money.js';
import { BPS_DENOMINATOR, type Bps } from '../quantity.js';

export type PricingError =
  'INVALID_PRICE' | 'INVALID_QUANTITY' | 'INVALID_RATE' | 'INVALID_STEP' | 'OVERFLOW';

/** Thrown inside this module only, turned into `{ ok: false, error: 'OVERFLOW' }` at the edges. */
class OverflowSignal extends Error {}

function fromBigInt(n: bigint): Micros {
  try {
    return fromBigIntRaw(n);
  } catch {
    throw new OverflowSignal('overflow');
  }
}

function guard<T>(f: () => PricingResult<T>): PricingResult<T> {
  try {
    return f();
  } catch (e) {
    if (e instanceof OverflowSignal) return { ok: false, error: 'OVERFLOW' };
    throw e;
  }
}

export type PricingResult<T> = { ok: true; value: T } | { ok: false; error: PricingError };

const okR = <T>(value: T): PricingResult<T> => ({ ok: true, value });
const errR = (error: PricingError): PricingResult<never> => ({ ok: false, error });

const BPS = BigInt(BPS_DENOMINATOR);

/** Net quantity in integer grams (per kg pricing) or milli-units (per unit pricing). */
export interface ParcelInput {
  /** Parcel price excl. VAT, micro-EUR. */
  parcelPriceHt: Micros;
  /** Approach costs rate (transport, duties), bps of the parcel price. */
  approachBps: Bps;
  /** Net quantity: grams or milli-units (1000 = 1 kg or 1 unit). */
  netQty: number;
  /** Expected loss (freinte), bps, in [0, 10000). */
  lossBps: Bps;
}

export interface PriceInput extends ParcelInput {
  targetMarginBps: Bps;
  vatBps: Bps;
  /** Store rounding step, micro-EUR (50_000 or 100_000). */
  stepMicros: Micros;
}

/** Exact non-negative rational n/d with d > 0. */
export interface Ratio {
  n: bigint;
  d: bigint;
}

export interface PriceResultValue {
  /** Cost per kg (or per unit) excl. VAT, micro-EUR, half-even. */
  cost: Micros;
  /** Computed selling price excl. VAT, micro-EUR, half-even. */
  computedHt: Micros;
  /** Computed selling price incl. VAT before rounding, micro-EUR, half-even. */
  computedTtc: Micros;
  /** Computed price rounded UP to the step, incl. VAT, micro-EUR. */
  roundedTtc: Micros;
  /** Real margin after rounding in parts per million (350664 = 35.0664 %), half-even. */
  realMarginPpm: number;
  /** True iff real margin >= target margin, decided on exact values (always true by construction). */
  meetsTarget: boolean;
}

function validRate(r: number, max: bigint): boolean {
  return Number.isSafeInteger(r) && r >= 0 && BigInt(r) < max;
}

function checkParcel(p: ParcelInput): PricingError | null {
  if (!Number.isSafeInteger(p.parcelPriceHt) || p.parcelPriceHt < 0) return 'INVALID_PRICE';
  if (!Number.isSafeInteger(p.netQty) || p.netQty <= 0) return 'INVALID_QUANTITY';
  if (!Number.isSafeInteger(p.approachBps) || p.approachBps < 0) return 'INVALID_RATE';
  if (!validRate(p.lossBps, BPS)) return 'INVALID_RATE';
  return null;
}

/** Exact cost per kg/unit in micro-EUR: P*(1+f)*1000 / (Q*(1-p)). */
function costRatio(p: ParcelInput): Ratio {
  return {
    n: BigInt(p.parcelPriceHt) * (BPS + BigInt(p.approachBps)) * 1000n,
    d: BigInt(p.netQty) * (BPS - BigInt(p.lossBps)),
  };
}

/** Exact selling price TTC in micro-EUR for a margin and VAT: C/(1-m)*(1+t). */
function priceRatio(cost: Ratio, marginBps: bigint, vatBps: bigint): Ratio {
  return { n: cost.n * (BPS + vatBps), d: cost.d * (BPS - marginBps) };
}

function ceilToStep(r: Ratio, step: bigint): bigint {
  return divRound(r.n, r.d * step, 'up') * step;
}

/** Unit cost from a parcel, micro-EUR per kg or per unit, rounded half-even to 1 micro. */
export function unitCost(p: ParcelInput): PricingResult<Micros> {
  return guard(() => {
    const e = checkParcel(p);
    if (e) return errR(e);
    const c = costRatio(p);
    return okR(fromBigInt(divRound(c.n, c.d, 'halfEven')));
  });
}

/** Selling price HT and TTC from a parcel, rounded up to the step, with the real margin. */
export function computePrice(i: PriceInput): PricingResult<PriceResultValue> {
  return guard(() => {
    const e = checkParcel(i);
    if (e) return errR(e);
    if (
      !validRate(i.targetMarginBps, BPS) ||
      !validRate(i.vatBps, BigInt(Number.MAX_SAFE_INTEGER))
    ) {
      return errR('INVALID_RATE');
    }
    if (!Number.isSafeInteger(i.stepMicros) || i.stepMicros <= 0) return errR('INVALID_STEP');
    const t = BigInt(i.vatBps);
    const m = BigInt(i.targetMarginBps);
    const step = BigInt(i.stepMicros);
    const c = costRatio(i);
    const ttc = priceRatio(c, m, t);
    const rounded = ceilToStep(ttc, step);
    const marginPpm = realMarginPpmExact(c, t, rounded);
    const meets = meetsMargin(c, t, rounded, m);
    return okR({
      cost: fromBigInt(divRound(c.n, c.d, 'halfEven')),
      computedHt: fromBigInt(divRound(c.n * BPS, c.d * (BPS - m), 'halfEven')),
      computedTtc: fromBigInt(divRound(ttc.n, ttc.d, 'halfEven')),
      roundedTtc: fromBigInt(rounded),
      realMarginPpm: Number(marginPpm),
      meetsTarget: meets,
    });
  });
}

/** Round a TTC price UP to the step (multiple of the step, >= value). */
export function roundUpPrice(ttc: Micros, stepMicros: Micros): PricingResult<Micros> {
  return guard(() => {
    if (!Number.isSafeInteger(stepMicros) || stepMicros <= 0) return errR('INVALID_STEP');
    if (!Number.isSafeInteger(ttc) || ttc < 0) return errR('INVALID_PRICE');
    return okR(fromBigInt(divRound(BigInt(ttc), BigInt(stepMicros), 'up') * BigInt(stepMicros)));
  });
}

function realMarginPpmExact(c: Ratio, t: bigint, roundedTtc: bigint): bigint {
  if (roundedTtc <= 0n) return 0n;
  // margin = 1 - C*(1+t)/R ; in ppm = 1e6 * (R*Cd*BPS - Cn*(BPS+t)) / (R*Cd*BPS)
  const den = roundedTtc * c.d * BPS;
  const num = den - c.n * (BPS + t);
  return divRound(num * 1_000_000n, den, 'halfEven');
}

function meetsMargin(c: Ratio, t: bigint, roundedTtc: bigint, targetBps: bigint): boolean {
  // margin >= m  <=>  C*(1+t) <= (1-m)*R   (exact)
  return c.n * (BPS + t) <= (BPS - targetBps) * c.d * roundedTtc;
}

/** Real margin after rounding, in ppm, for a given cost and a price TTC. Exact then half-even. */
export function realMarginPpm(
  cost: Micros,
  roundedTtc: Micros,
  vatBps: Bps,
): PricingResult<number> {
  if (
    !Number.isSafeInteger(cost) ||
    cost < 0 ||
    !Number.isSafeInteger(roundedTtc) ||
    roundedTtc < 0
  ) {
    return errR('INVALID_PRICE');
  }
  if (!Number.isSafeInteger(vatBps) || vatBps < 0) return errR('INVALID_RATE');
  return okR(
    Number(realMarginPpmExact({ n: BigInt(cost), d: 1n }, BigInt(vatBps), BigInt(roundedTtc))),
  );
}

/**
 * Minimum acceptable price TTC for a floor margin: C/(1-floor)*(1+t), rounded UP to the step.
 * A proposed price under it is refused at save and this value is shown.
 */
export function floorPriceTtc(
  i: Omit<PriceInput, 'targetMarginBps'> & { floorMarginBps: Bps },
): PricingResult<Micros> {
  return guard(() => {
    const e = checkParcel(i);
    if (e) return errR(e);
    if (!validRate(i.floorMarginBps, BPS) || !Number.isSafeInteger(i.vatBps) || i.vatBps < 0) {
      return errR('INVALID_RATE');
    }
    if (!Number.isSafeInteger(i.stepMicros) || i.stepMicros <= 0) return errR('INVALID_STEP');
    const r = priceRatio(costRatio(i), BigInt(i.floorMarginBps), BigInt(i.vatBps));
    return okR(fromBigInt(ceilToStep(r, BigInt(i.stepMicros))));
  });
}

/** A proposed price is accepted iff it is at or above the floor price (no floor: always accepted). */
export function isPriceAccepted(proposedTtc: Micros, floorTtc: Micros | null): boolean {
  return floorTtc === null || proposedTtc >= floorTtc;
}

/** Margin rule at one level of the hierarchy; every field is optional except at store level. */
export interface MarginRule {
  targetMarginBps?: Bps;
  floorMarginBps?: Bps;
  stepMicros?: Micros;
}

export interface StoreMarginRule {
  targetMarginBps: Bps;
  floorMarginBps: Bps;
  stepMicros: Micros;
}

export interface EffectiveRule extends StoreMarginRule {
  /** Which level supplied each field. */
  source: { target: RuleLevel; floor: RuleLevel; step: RuleLevel };
}
export type RuleLevel = 'product' | 'category' | 'store';

/** Hierarchy: product rule, then category rule, then store default, resolved per field. */
export function resolveRule(
  product: MarginRule | null | undefined,
  category: MarginRule | null | undefined,
  store: StoreMarginRule,
): EffectiveRule {
  const pick = <K extends keyof MarginRule>(k: K): [NonNullable<MarginRule[K]>, RuleLevel] => {
    if (product?.[k] !== undefined) return [product[k] as NonNullable<MarginRule[K]>, 'product'];
    if (category?.[k] !== undefined) return [category[k] as NonNullable<MarginRule[K]>, 'category'];
    return [store[k] as NonNullable<MarginRule[K]>, 'store'];
  };
  const [targetMarginBps, target] = pick('targetMarginBps');
  const [floorMarginBps, floor] = pick('floorMarginBps');
  const [stepMicros, step] = pick('stepMicros');
  return { targetMarginBps, floorMarginBps, stepMicros, source: { target, floor, step } };
}

/** Cost change threshold: 3 % (300 bps). Strictly above proposes; exactly 3 % does not. */
export const COST_CHANGE_THRESHOLD_BPS = 300;

export interface CostChange {
  /** |new - old| / old in ppm, half-even (display only). */
  changePpm: number;
  direction: 'up' | 'down' | 'none';
  /** Decided on the exact rate, strictly above the threshold. Decreases count. */
  propose: boolean;
}

/** Cost change analysis. Previous cost must be > 0 (INVALID_PRICE otherwise: spec is silent). */
export function costChange(
  oldCost: Micros,
  newCost: Micros,
  thresholdBps: number = COST_CHANGE_THRESHOLD_BPS,
): PricingResult<CostChange> {
  if (!Number.isSafeInteger(oldCost) || oldCost <= 0) return errR('INVALID_PRICE');
  if (!Number.isSafeInteger(newCost) || newCost < 0) return errR('INVALID_PRICE');
  if (!Number.isSafeInteger(thresholdBps) || thresholdBps < 0) return errR('INVALID_RATE');
  const o = BigInt(oldCost);
  const n = BigInt(newCost);
  const diff = n > o ? n - o : o - n;
  return okR({
    changePpm: Number(divRound(diff * 1_000_000n, o, 'halfEven')),
    direction: n > o ? 'up' : n < o ? 'down' : 'none',
    propose: diff * BPS > BigInt(thresholdBps) * o,
  });
}

/**
 * Cost change between two unit costs that were each rounded half-even to 1 micro (so each is off
 * by at most half a micro and the difference by at most 1 micro). Proposes only when the change
 * is above the threshold even after giving it the benefit of that rounding error: an exact 3 %
 * rise never proposes, whatever the rounding direction of the two costs. Just above 3 % still
 * does (a difference of a few micros or more).
 */
export function costChangeProposesRounded(
  oldCost: Micros,
  newCost: Micros,
  thresholdBps: number = COST_CHANGE_THRESHOLD_BPS,
): PricingResult<boolean> {
  if (!Number.isSafeInteger(oldCost) || oldCost <= 0) return errR('INVALID_PRICE');
  if (!Number.isSafeInteger(newCost) || newCost < 0) return errR('INVALID_PRICE');
  if (!Number.isSafeInteger(thresholdBps) || thresholdBps < 0) return errR('INVALID_RATE');
  const o = BigInt(oldCost);
  const n = BigInt(newCost);
  const diff = n > o ? n - o : o - n;
  const slack = diff > 1n ? diff - 1n : 0n;
  // slack / (old + 1/2) > threshold, taking the old cost at its largest possible exact value.
  return okR(slack * BPS * 2n > BigInt(thresholdBps) * (2n * o + 1n));
}

/** True iff the cost change is strictly above the threshold (exactly 3 % does not propose). */
export function costChangeProposes(
  oldCost: Micros,
  newCost: Micros,
  thresholdBps: number = COST_CHANGE_THRESHOLD_BPS,
): PricingResult<boolean> {
  const r = costChange(oldCost, newCost, thresholdBps);
  return r.ok ? okR(r.value.propose) : r;
}
