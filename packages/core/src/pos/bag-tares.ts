// Bag tares of the store (« Sac kraft », « Sac plastique »), in grams. Pure: no I/O.
import type { SettingValue } from './settings.js';

export const TARE_BAG_KRAFT_KEY = 'tare:bag_kraft';
export const TARE_BAG_PLASTIC_KEY = 'tare:bag_plastic';
export const BAG_TARE_KEYS = [TARE_BAG_KRAFT_KEY, TARE_BAG_PLASTIC_KEY] as const;
export type BagTareKey = (typeof BAG_TARE_KEYS)[number];

/** Décision provisoire: defaults until the manager weighs the real bags. */
export const DEFAULT_BAG_TARES = { kraftGrams: 8, plasticGrams: 3 } as const;
export const MAX_BAG_TARE_GRAMS = 200;

export interface BagTares {
  kraftGrams: number;
  plasticGrams: number;
}

export const isBagTareGrams = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= MAX_BAG_TARE_GRAMS;

/** Value in force, or the default when absent or invalid. */
export function decodeBagTares(get: (key: string) => SettingValue | undefined): BagTares {
  const one = (key: string, dflt: number): number => {
    const v = get(key);
    return isBagTareGrams(v) ? v : dflt;
  };
  return {
    kraftGrams: one(TARE_BAG_KRAFT_KEY, DEFAULT_BAG_TARES.kraftGrams),
    plasticGrams: one(TARE_BAG_PLASTIC_KEY, DEFAULT_BAG_TARES.plasticGrams),
  };
}
