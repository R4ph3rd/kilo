// Pricing read helpers over the projection (pure, no I/O): effective rule, reference cost,
// floor, and the proposals queue. Rules and prices come from events only.
import {
  bps,
  compareEventStamps,
  micros,
  floorPriceTtc,
  realMarginPpm,
  resolveRule,
  type EffectiveRule,
  type Id,
  type MarginRule,
  type PriceSnapshot,
  type StoreMarginRule,
} from '@kilo/core';
import { priceRuleKey, type KiloState } from './state.js';

/** Store default when no rule is written: 30 % target, 20 % floor, step 0.05 EUR. */
export const STORE_DEFAULT_RULE: StoreMarginRule = {
  targetMarginBps: bps(3000),
  floorMarginBps: bps(2000),
  stepMicros: micros(50_000),
};

/**
 * Approach costs rate per supplier (bps of the parcel price, default 0) lives in the settings
 * projection under this key prefix, written by `setApproachRate` (a `settings.changed` event).
 */
export const APPROACH_PREFIX = 'approach:';
export const approachKey = (supplierId: Id): string => `${APPROACH_PREFIX}${supplierId}`;

export function approachBps(s: KiloState, supplierId: Id): number {
  const v = s.settings.get(approachKey(supplierId));
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0;
}

function ruleAt(s: KiloState, level: 'product' | 'category', id: string): MarginRule | null {
  const r = s.priceRules.get(priceRuleKey(level, id));
  if (!r) return null;
  const out: MarginRule = { targetMarginBps: r.targetMarginBps, floorMarginBps: r.floorMarginBps };
  if (r.stepMicros !== null) out.stepMicros = r.stepMicros;
  return out;
}

/** Store rule: the store-level `price_rule.set` over the built-in default. */
export function storeRule(s: KiloState): StoreMarginRule {
  const r = s.priceRules.get(priceRuleKey('store', null));
  if (!r) return STORE_DEFAULT_RULE;
  return {
    targetMarginBps: r.targetMarginBps,
    floorMarginBps: r.floorMarginBps,
    stepMicros: r.stepMicros ?? STORE_DEFAULT_RULE.stepMicros,
  };
}

/** Product rule, then category rule, then store rule (null if the product is unknown). */
export function effectiveRule(s: KiloState, productId: Id): EffectiveRule | null {
  const p = s.products.get(productId);
  if (!p) return null;
  return resolveRule(
    ruleAt(s, 'product', productId),
    ruleAt(s, 'category', p.category),
    storeRule(s),
  );
}

const before = (s: KiloState, a: Id, b: Id): boolean =>
  compareEventStamps(s.proposalStamps.get(a)!, s.proposalStamps.get(b)!) < 0;

/** Latest proposal of a product in event order (a tie on time keeps the order of writing). */
export function latestProposalId(s: KiloState, productId: Id): Id | null {
  let best: Id | null = null;
  for (const id of s.proposalsByProduct.get(productId) ?? [])
    if (best === null || before(s, best, id)) best = id;
  return best;
}

/**
 * Reference cost of a product: the cost of its latest proposal with a known cost (whatever its
 * outcome: an ignored proposal still moves the reference, so only a further change proposes
 * again), else the cost of the snapshot in force. Null when no cost is known.
 */
export function referenceCost(s: KiloState, productId: Id): number | null {
  let best: Id | null = null;
  for (const id of s.proposalsByProduct.get(productId) ?? []) {
    if ((s.proposals.get(id)?.costMicros ?? 0) <= 0) continue;
    if (best === null || before(s, best, id)) best = id;
  }
  if (best !== null) return s.proposals.get(best)!.costMicros;
  const snapId = s.latestSnapshotByProduct.get(productId);
  const c = snapId ? (s.snapshots.get(snapId)?.costMicros ?? 0) : 0;
  return c > 0 ? c : null;
}

/** Minimum price TTC for a unit cost under the effective rule floor, or null when not computable. */
export function floorMinimum(s: KiloState, productId: Id, costMicros: number): number | null {
  const rule = effectiveRule(s, productId);
  const p = s.products.get(productId);
  if (!rule || !p || !(costMicros > 0)) return null;
  const r = floorPriceTtc({
    parcelPriceHt: costMicros as never,
    approachBps: 0 as never,
    netQty: 1000,
    lossBps: 0 as never,
    vatBps: p.vatBps,
    stepMicros: rule.stepMicros,
    floorMarginBps: rule.floorMarginBps as never,
  });
  return r.ok ? r.value : null;
}

/** True when the floor price of this unit cost cannot be computed because it overflows. */
export function floorOverflows(s: KiloState, productId: Id, costMicros: number): boolean {
  const rule = effectiveRule(s, productId);
  const p = s.products.get(productId);
  if (!rule || !p || !(costMicros > 0)) return false;
  const r = floorPriceTtc({
    parcelPriceHt: costMicros as never,
    approachBps: 0 as never,
    netQty: 1000,
    lossBps: 0 as never,
    vatBps: p.vatBps,
    stepMicros: rule.stepMicros,
    floorMarginBps: rule.floorMarginBps as never,
  });
  return !r.ok && r.error === 'OVERFLOW';
}

export type ProposalStatus = 'pending' | 'validated' | 'ignored' | 'superseded';

export interface ProposalView {
  proposalId: Id;
  productId: Id;
  productName: string;
  status: ProposalStatus;
  origin: string;
  deliveryId: Id | null;
  proposedAt: string;
  /** Unit cost proposed on (micro-EUR per kg or unit); 0 when unknown. */
  costMicros: number;
  /** Cost of the previous reference, null when none. */
  previousCostMicros: number | null;
  proposedPriceTtcMicros: number;
  /** Price in force when the view was built, null when none. */
  previousPriceTtcMicros: number | null;
  /** Real margin of the proposed price in ppm, null when the cost is unknown. */
  realMarginPpm: number | null;
  targetMarginBps: number;
  floorMarginBps: number;
  /** Minimum price TTC allowed by the floor, null when the cost is unknown. */
  floorMinimumMicros: number | null;
  /** Snapshot written on validation. */
  snapshotId: Id | null;
  /** Ignore reason. */
  reason: string | null;
}

export function proposalStatus(s: KiloState, proposalId: Id): ProposalStatus | null {
  const p = s.proposals.get(proposalId);
  if (!p) return null;
  if (s.validations.has(proposalId)) return 'validated';
  if (s.rejections.has(proposalId)) return 'ignored';
  const latest = latestProposalId(s, p.productId);
  if (latest !== proposalId) return 'superseded';
  for (const id of s.proposalsByProduct.get(p.productId) ?? [])
    if (s.proposals.get(id)?.adjustsProposalId === proposalId) return 'superseded';
  return 'pending';
}

export function proposalView(
  s: KiloState,
  proposalId: Id,
  prior: PriceSnapshot | null,
): ProposalView | null {
  const p = s.proposals.get(proposalId);
  const status = proposalStatus(s, proposalId);
  if (!p || !status) return null;
  const product = s.products.get(p.productId);
  const rule = effectiveRule(s, p.productId);
  const margin =
    p.costMicros > 0 && product
      ? realMarginPpm(p.costMicros, p.priceTtcMicros, product.vatBps)
      : null;
  return {
    proposalId,
    productId: p.productId,
    productName: product?.name ?? '',
    status,
    origin: p.origin,
    deliveryId: p.deliveryId ?? null,
    proposedAt: s.proposalStamps.get(proposalId)?.at ?? '',
    costMicros: p.costMicros,
    previousCostMicros: prior && prior.costMicros > 0 ? prior.costMicros : null,
    proposedPriceTtcMicros: p.priceTtcMicros,
    previousPriceTtcMicros: prior?.priceTtcMicros ?? null,
    realMarginPpm: margin && margin.ok ? margin.value : null,
    targetMarginBps: rule?.targetMarginBps ?? 0,
    floorMarginBps: rule?.floorMarginBps ?? 0,
    floorMinimumMicros: floorMinimum(s, p.productId, p.costMicros),
    snapshotId: s.validations.get(proposalId)?.snapshotId ?? null,
    reason: s.rejections.get(proposalId)?.reason ?? null,
  };
}
