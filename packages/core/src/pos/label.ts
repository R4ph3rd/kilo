import { divHalfUp } from './result.js';

/**
 * Stock estimate, in grams, of a price-embedded label sold on a kg product:
 * round_half_up(amount x 1000 / price per kg). Not a scale reading (invariant 4).
 * Returns null when the price is not a positive integer (no usable snapshot): no invented quantity.
 */
export function labelPriceGrams(
  amountMicros: number,
  pricePerKgMicros: number | null,
): number | null {
  if (!Number.isSafeInteger(amountMicros) || amountMicros < 0) return null;
  if (pricePerKgMicros === null || !Number.isSafeInteger(pricePerKgMicros) || pricePerKgMicros <= 0)
    return null;
  return Number(divHalfUp(BigInt(amountMicros) * 1000n, BigInt(pricePerKgMicros)));
}
