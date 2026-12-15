import type { LotAllocation } from '../types/entities.js';
import { err, ok, type Result } from './result.js';

export interface LotStock {
  lotId: string;
  /** DLC or DDM, ISO date. Null sorts last. */
  expiry: string | null;
  /** Reception timestamp, ISO. Tie-break: oldest first. */
  receivedAt: string;
  /** Theoretical stock, grams or milli-units. */
  available: number;
  /** Bulk bins: timestamp of the latest fill of this lot into the bin. */
  lastFilledAt?: string | null;
}

export interface AllocationInput {
  /** Grams or milli-units, positive integer. */
  quantity: number;
  lots: LotStock[];
  /** Sold from a bulk bin: the lot of the latest fill is drawn first (invariant 6). */
  fromBulkBin?: boolean;
}

export interface AllocationResult {
  allocations: LotAllocation[];
  /** Quantity beyond theoretical stock, added to the last lot in FEFO order, or to the lot of the latest fill for a bulk bin. */
  oversoldQuantity: number;
  oversold: boolean;
}

export type AllocationError = 'invalid_quantity' | 'no_lots';

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function fefoCompare(a: LotStock, b: LotStock): number {
  if (a.expiry !== b.expiry) {
    if (a.expiry === null) return 1;
    if (b.expiry === null) return -1;
    const c = cmp(a.expiry, b.expiry);
    if (c) return c;
  }
  return cmp(a.receivedAt, b.receivedAt) || cmp(a.lotId, b.lotId);
}

/** Order in which lots are drawn. Pure, does not mutate its input. */
export function drawOrder(lots: readonly LotStock[], fromBulkBin = false): LotStock[] {
  return [...lots].sort((a, b) => {
    if (fromBulkBin) {
      const fa = a.lastFilledAt ?? null;
      const fb = b.lastFilledAt ?? null;
      if (fa !== fb) {
        if (fa === null) return 1;
        if (fb === null) return -1;
        return cmp(fb, fa); // latest fill first
      }
    }
    return fefoCompare(a, b);
  });
}

/** FEFO allocation. Returns allocations, not stock moves. */
export function allocateFefo(input: AllocationInput): Result<AllocationResult, AllocationError> {
  if (!Number.isSafeInteger(input.quantity) || input.quantity <= 0) return err('invalid_quantity');
  if (input.lots.length === 0) return err('no_lots');
  const order = drawOrder(input.lots, input.fromBulkBin);
  const taken = new Map<string, number>();
  let remaining = input.quantity;
  for (const lot of order) {
    if (remaining === 0) break;
    const take = Math.min(remaining, Math.max(0, lot.available));
    if (take > 0) {
      taken.set(lot.lotId, take);
      remaining -= take;
    }
  }
  let oversoldFlagLot: string | null = null;
  if (remaining > 0) {
    // Bulk bin: the lot of the latest fill (first in draw order). Otherwise the last in FEFO order.
    const last = (input.fromBulkBin ? order[0] : order[order.length - 1]) as LotStock;
    taken.set(last.lotId, (taken.get(last.lotId) ?? 0) + remaining);
    oversoldFlagLot = last.lotId;
  }
  const allocations: LotAllocation[] = [];
  for (const lot of order) {
    const q = taken.get(lot.lotId);
    if (q === undefined) continue;
    const a: LotAllocation = { lotId: lot.lotId, quantity: q as LotAllocation['quantity'] };
    if (lot.lotId === oversoldFlagLot) a.oversold = true;
    allocations.push(a);
  }
  return ok({ allocations, oversoldQuantity: remaining, oversold: remaining > 0 });
}
