import { fromBigInt, type Micros } from '../money.js';
import { divHalfUp, err, ok, type Result } from './result.js';

export interface RefundableLine {
  saleLineId: string;
  /** Sold quantity: grams or milli-units. */
  quantity: number;
  /** Amount actually paid for the line (after line and ticket discounts). */
  paidTotalMicros: number;
}

export interface EarlierRefund {
  saleLineId: string;
  quantity: number;
  amountMicros: number;
}

export interface RefundRequestLine {
  saleLineId: string;
  quantity: number;
}

export type RefundError =
  'empty_refund' | 'unknown_line' | 'invalid_quantity' | 'quantity_exceeds_sold' | 'duplicate_line';

export interface RefundLine {
  saleLineId: string;
  quantity: number;
  amountMicros: Micros;
}

export interface RefundResult {
  lines: RefundLine[];
  totalMicros: Micros;
}

const CENT = 10_000n;

/**
 * Validate a refund against sold quantities minus earlier refunds. The amount is pro rata to the
 * paid line total, half up to the cent. Refunding the whole remaining quantity returns exactly
 * the remaining paid amount, so refunds never exceed what was paid.
 */
export function computeRefund(
  soldLines: readonly RefundableLine[],
  earlier: readonly EarlierRefund[],
  request: readonly RefundRequestLine[],
): Result<RefundResult, RefundError> {
  if (request.length === 0) return err('empty_refund');
  const byId = new Map(soldLines.map((l) => [l.saleLineId, l]));
  const seen = new Set<string>();
  const lines: RefundLine[] = [];
  let total = 0n;
  for (const r of request) {
    const sold = byId.get(r.saleLineId);
    if (!sold) return err('unknown_line');
    if (seen.has(r.saleLineId)) return err('duplicate_line');
    seen.add(r.saleLineId);
    if (!Number.isSafeInteger(r.quantity) || r.quantity <= 0) return err('invalid_quantity');
    const prior = earlier.filter((e) => e.saleLineId === r.saleLineId);
    const priorQty = prior.reduce((a, e) => a + e.quantity, 0);
    const priorAmt = prior.reduce((a, e) => a + BigInt(e.amountMicros), 0n);
    const remaining = sold.quantity - priorQty;
    if (r.quantity > remaining) return err('quantity_exceeds_sold');
    const paid = BigInt(sold.paidTotalMicros);
    let amount: bigint;
    if (r.quantity === remaining) amount = paid - priorAmt;
    else {
      amount = divHalfUp(paid * BigInt(r.quantity), BigInt(sold.quantity) * CENT) * CENT;
      if (amount > paid - priorAmt) amount = paid - priorAmt;
    }
    total += amount;
    lines.push({
      saleLineId: r.saleLineId,
      quantity: r.quantity,
      amountMicros: fromBigInt(amount),
    });
  }
  return ok({ lines, totalMicros: fromBigInt(total) });
}
