import type { MatchResult } from './match.js';

export interface MatchingRate {
  total: number;
  /** Lines resolved by `alias` alone: the automatic figure. */
  automatic: number;
  /** Lines resolved by alias or a recognised GTIN at another supplier (needs confirmation). */
  assisted: number;
  /** Basis points (10000 = 100 %), integer, rounded half up. 0 when total is 0. */
  automaticBps: number;
  assistedBps: number;
}

function ratio(n: number, d: number): number {
  return d === 0 ? 0 : Math.floor((n * 20_000 + d) / (2 * d));
}

export function matchingRate(results: readonly MatchResult[]): MatchingRate {
  const total = results.length;
  const certain = (r: MatchResult) => r.step === 'alias' && !r.requiresConfirmation;
  const automatic = results.filter(certain).length;
  const assisted = results.filter(
    (r) => r.step === 'alias' || r.step === 'gtin-other-supplier',
  ).length;
  return {
    total,
    automatic,
    assisted,
    automaticBps: ratio(automatic, total),
    assistedBps: ratio(assisted, total),
  };
}
