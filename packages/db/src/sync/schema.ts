import { KILO_EVENT_TYPES, type StockReason } from '@kilo/core';

/**
 * What this build can read. An older build refuses newer events and its pull cursor moves past
 * them, so the sync engine restarts the pull when this changes (K-PLT-162).
 *
 * Nothing here is maintained by hand: the event types come from the compile-time exhaustive list
 * of core, and the map below does not typecheck while a `StockReason` is missing from it.
 */
const STOCK_REASON_MAP: { [R in StockReason]: true } = {
  reception: true,
  sale: true,
  loss: true,
  inventory: true,
  return: true,
  opening: true,
};

export const STOCK_REASONS = Object.keys(STOCK_REASON_MAP) as StockReason[];

/** Fingerprint of the known event types and stock reasons, independent of their order. */
export function syncSchema(
  types: readonly string[] = KILO_EVENT_TYPES,
  reasons: readonly string[] = STOCK_REASONS,
): string {
  return `types:${[...types].sort().join(',')};reasons:${[...reasons].sort().join(',')}`;
}

/**
 * True for a refusal an app update can lift (`ImportResult.rejected[].reason`): a type this build
 * does not know, or a payload its guards refuse. A broken chain or hash is not one.
 */
export function needsNewerVersion(reason: string): boolean {
  return (
    reason === 'malformed event: unknown type' ||
    /^malformed event: invalid \S+ payload/.test(reason)
  );
}
