import { fromBigInt, type Micros } from '../money.js';
import type { Bps } from '../quantity.js';
import type { PaymentMethod, VatBreakdownLine } from '../types/entities.js';
import { discountAmount, type DiscountSpec, type PricedLine } from './line.js';
import { CENT, divHalfUp, err, ok, type Result } from './result.js';

export type TicketError =
  | 'negative_amount'
  | 'discount_exceeds_total'
  | 'invalid_discount'
  | 'insufficient_payment'
  | 'overpayment_non_cash'
  | 'invalid_cancelled_index'
  | 'invalid_payment';

export interface PaymentInput {
  method: PaymentMethod;
  amountMicros: number;
}

export interface TicketInput {
  /** Priced lines (see priceLine), cancelled ones included at their index. */
  lines: PricedLine[];
  cancelledLineIndexes?: number[];
  /** Ticket-level discount. */
  discount?: DiscountSpec;
  /** Omit to compute totals only (no payment checks). */
  payments?: PaymentInput[];
}

export interface TicketTotals {
  /** One entry per input line (cancelled lines included, for display). */
  lineTotalsMicros: Micros[];
  /** Sum of active lines after line discounts, before the ticket discount. */
  subtotalMicros: Micros;
  /** Sum of line-level discounts on active lines. */
  lineDiscountsMicros: Micros;
  /** Ticket-level discount. */
  discountMicros: Micros;
  totalMicros: Micros;
  vat: VatBreakdownLine[];
  paidMicros: Micros;
  changeMicros: Micros;
}

/** VAT extracted from a TTC amount: ht = round_half_up(ttc * 10000 / (10000 + bps)). */
export function extractVat(ttc: bigint, vatBps: number): { ht: bigint; vat: bigint } {
  const ht = divHalfUp(ttc * 10_000n, 10_000n + BigInt(vatBps));
  return { ht, vat: ttc - ht };
}

export function computeTicket(input: TicketInput): Result<TicketTotals, TicketError> {
  const cancelled = new Set(input.cancelledLineIndexes ?? []);
  for (const i of cancelled) {
    if (!Number.isInteger(i) || i < 0 || i >= input.lines.length)
      return err('invalid_cancelled_index');
  }
  const active = input.lines.filter((_, i) => !cancelled.has(i));
  const subtotal = active.reduce((a, l) => a + BigInt(l.totalMicros), 0n);
  const lineDiscounts = active.reduce((a, l) => a + BigInt(l.discountMicros), 0n);

  const d = discountAmount(subtotal, input.discount);
  if (!d.ok) return err(d.error);
  const discount = d.value;

  // TTC per rate, then spread the discount pro rata (whole cents), remainder on the largest rate.
  const perRate = new Map<number, bigint>();
  for (const l of active)
    perRate.set(l.vatBps, (perRate.get(l.vatBps) ?? 0n) + BigInt(l.totalMicros));
  const rates = [...perRate.keys()].sort((a, b) => a - b);
  const share = new Map<number, bigint>();
  if (discount > 0n && subtotal > 0n) {
    const discCents = discount / CENT;
    let given = 0n;
    let largest = rates[0] as number;
    for (const r of rates) {
      const ttc = perRate.get(r) as bigint;
      const s = (discCents * ttc) / subtotal;
      share.set(r, s);
      given += s;
      if (ttc >= (perRate.get(largest) as bigint)) largest = r;
    }
    share.set(largest, (share.get(largest) ?? 0n) + (discCents - given));
  }
  const vat: VatBreakdownLine[] = [];
  let total = 0n;
  for (const r of rates) {
    const ttc = (perRate.get(r) as bigint) - (share.get(r) ?? 0n) * CENT;
    const { ht, vat: v } = extractVat(ttc, r);
    vat.push({
      vatBps: r as Bps,
      baseHtMicros: fromBigInt(ht),
      vatMicros: fromBigInt(v),
      ttcMicros: fromBigInt(ttc),
    });
    total += ttc;
  }

  let paid = 0n;
  let change = 0n;
  if (input.payments) {
    let cash = 0n;
    for (const p of input.payments) {
      if (!Number.isSafeInteger(p.amountMicros)) return err('invalid_payment');
      if (p.amountMicros < 0) return err('negative_amount');
      paid += BigInt(p.amountMicros);
      if (p.method === 'cash') cash += BigInt(p.amountMicros);
    }
    if (paid < total) return err('insufficient_payment');
    change = paid - total;
    // Change comes from cash only.
    if (change > cash) return err('overpayment_non_cash');
  }

  return ok({
    lineTotalsMicros: input.lines.map((l) => l.totalMicros),
    subtotalMicros: fromBigInt(subtotal),
    lineDiscountsMicros: fromBigInt(lineDiscounts),
    discountMicros: fromBigInt(discount),
    totalMicros: fromBigInt(total),
    vat,
    paidMicros: fromBigInt(paid),
    changeMicros: fromBigInt(change),
  });
}
