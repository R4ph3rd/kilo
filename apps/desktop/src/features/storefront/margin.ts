// Margin warnings for online offers (M8-4: warn, never block). Integer maths only (BigInt).
import { bps, divRound, micros, promoPriceMicros, realMarginPpm } from '@kilo/core';

/** What the till knows about a product: reference cost, current price, VAT and target margin. */
export interface MarginBasis {
  productId: string;
  name: string;
  saleUnit: 'kg' | 'piece';
  vatBps: number;
  /** Cost per kg or per piece, 0 when unknown. */
  costMicros: number;
  /** Current TTC price per kg or per piece, null when none is validated. */
  unitPriceMicros: number | null;
  targetMarginBps: number;
  stepMicros: number;
}

const QTY = 1000n;

/** Regular TTC price of a quantity (grams or milli-units): same rounding as the public projection. */
export function lineRegularMicros(unitPriceMicros: number, quantity: number): number {
  return Number(divRound(BigInt(unitPriceMicros) * BigInt(quantity), QTY, 'halfEven'));
}

/** Sum of the regular prices of a basket, null when an item has no price. */
export function basketRegularMicros(
  items: { productId: string; quantity: number }[],
  basis: Map<string, MarginBasis>,
): number | null {
  let sum = 0;
  for (const i of items) {
    const b = basis.get(i.productId);
    if (!b || b.unitPriceMicros === null) return null;
    sum += lineRegularMicros(b.unitPriceMicros, i.quantity);
  }
  return sum;
}

/** Saving of a basket in whole percent (rounded down), 0 when it does not save anything. */
export function savingPercent(regular: number, price: number): number {
  if (regular <= 0 || price >= regular) return 0;
  return Number((BigInt(regular - price) * 100n) / BigInt(regular));
}

/**
 * Products under their target margin at the promo price of a percent offer (price minus the
 * percentage, rounded up to the step, as the storefront shows it).
 */
export function percentMarginWarnings(
  productIds: string[],
  percentBps: number,
  basis: Map<string, MarginBasis>,
): string[] {
  const out: string[] = [];
  for (const id of productIds) {
    const b = basis.get(id);
    if (!b || b.unitPriceMicros === null || b.costMicros <= 0) continue;
    const promo = promoPriceMicros(b.unitPriceMicros, percentBps, b.stepMicros);
    const m = realMarginPpm(micros(b.costMicros), micros(promo), bps(b.vatBps));
    if (m.ok && m.value < b.targetMarginBps * 100) out.push(b.name);
  }
  return out;
}

/**
 * True when the basket price brings the margin under the target (HT weighted by the regular
 * price of the items). Unknown costs are ignored; with none known there is nothing to say.
 */
export function basketBelowTarget(
  items: { productId: string; quantity: number }[],
  priceTtcMicros: number,
  basis: Map<string, MarginBasis>,
): boolean {
  let regularTtc = 0n;
  let regularHt = 0n;
  let weightedTarget = 0n;
  let cost = 0n;
  for (const i of items) {
    const b = basis.get(i.productId);
    if (!b || b.unitPriceMicros === null || b.costMicros <= 0) return false;
    const ttc = BigInt(lineRegularMicros(b.unitPriceMicros, i.quantity));
    const ht = divRound(ttc * 10_000n, 10_000n + BigInt(b.vatBps), 'halfEven');
    regularTtc += ttc;
    regularHt += ht;
    weightedTarget += BigInt(b.targetMarginBps) * ht;
    cost += divRound(BigInt(b.costMicros) * BigInt(i.quantity), QTY, 'halfEven');
  }
  if (regularTtc === 0n || regularHt === 0n) return false;
  const ht = divRound(BigInt(priceTtcMicros) * regularHt, regularTtc, 'halfEven');
  if (ht <= 0n) return true;
  // margin = (ht - cost) / ht, in bps, under the weighted target: cross-multiplied.
  return (ht - cost) * 10_000n * regularHt < weightedTarget * ht;
}
