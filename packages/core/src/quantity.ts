import { assertSafeInt, type Brand } from './brand.js';

/** Integer grams. */
export type Grams = Brand<number, 'Grams'>;
/** Integer milli-units (1 piece = 1000). */
export type MilliUnits = Brand<number, 'MilliUnits'>;
/** Basis points: 550 = 5.5 %, 3500 = 35 %. Used for VAT and rates (margin). */
export type Bps = Brand<number, 'Bps'>;

export function grams(n: number): Grams {
  assertSafeInt(n, 'Grams');
  return n as Grams;
}

export function milliUnits(n: number): MilliUnits {
  assertSafeInt(n, 'MilliUnits');
  return n as MilliUnits;
}

export function bps(n: number): Bps {
  assertSafeInt(n, 'Bps');
  return n as Bps;
}

export const BPS_DENOMINATOR = 10_000;
