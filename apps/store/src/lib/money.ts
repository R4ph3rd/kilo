import type { StorefrontProduct } from '@kilo/core';
import type { WeightOption } from '@kilo/design-system';

const MICROS_PER_CENT = 10_000;

/** Weight steps offered for a kg product, in grams. */
export const WEIGHT_STEPS_G: readonly number[] = [250, 500, 1000, 2000];
export const DEFAULT_WEIGHT_G = 500;

/** Price of `grams` at `pricePerKgMicros`, integer micro-euros, rounded to the nearest cent (integer arithmetic). */
export function weightPrice(pricePerKgMicros: number, grams: number): number {
  const micros = pricePerKgMicros * grams;
  // micros is micro-euros times grams: divide by 1000 g and round half up to a whole cent.
  const cents = Math.floor((micros + (1000 * MICROS_PER_CENT) / 2) / (1000 * MICROS_PER_CENT));
  return cents * MICROS_PER_CENT;
}

/** Unit price a customer pays today: the promo price when there is one. */
export function currentPrice(p: StorefrontProduct): number {
  return p.promo ? p.promo.priceTtcMicros : p.priceTtcMicros;
}

/** Integer percent off, rounded down. */
export function percentOff(bps: number): number {
  return Math.floor(bps / 100);
}

export function weightLabel(grams: number): string {
  return grams >= 1000 && grams % 1000 === 0 ? `${grams / 1000} kg` : `${grams} g`;
}

export function weightOptions(): WeightOption[] {
  return WEIGHT_STEPS_G.map((value) => ({ value, label: weightLabel(value) }));
}
