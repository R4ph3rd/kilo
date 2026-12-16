// FISCAL: closure totals and perpetual grand totals. Changes here need human review.
import { fromBigInt, type Micros } from '../money.js';
import type { Bps } from '../quantity.js';
import type { PaymentMethod, VatBreakdownLine } from '../types/entities.js';
import { computeZ, type ClosingRefund, type ClosingSale, type ZTotals } from '../pos/closing.js';

/** Totals of a closed period (day, month or year). Subset of the Z totals. */
export interface ClosureTotals {
  salesCount: number;
  refundsCount: number;
  abandonedCount: number;
  salesTotalMicros: Micros;
  refundsTotalMicros: Micros;
  netTotalMicros: Micros;
  /** Totals per payment method (money kept: payments minus change minus refunds). */
  byMethod: ZTotals['byMethod'];
  /** Sales minus refunds per VAT rate. */
  byVat: VatBreakdownLine[];
}

/**
 * Perpetual grand totals: cumulative since the first sale of the register, never reset.
 * Refunds reduce the net total and also accumulate in their own total.
 */
export interface GrandTotals {
  salesCount: number;
  refundsCount: number;
  salesTotalMicros: Micros;
  refundsTotalMicros: Micros;
  netTotalMicros: Micros;
}

export const EMPTY_GRAND_TOTALS: GrandTotals = {
  salesCount: 0,
  refundsCount: 0,
  salesTotalMicros: 0 as Micros,
  refundsTotalMicros: 0 as Micros,
  netTotalMicros: 0 as Micros,
};

const METHODS: PaymentMethod[] = ['cash', 'card', 'cheque', 'voucher'];

/** Closure totals of a set of tickets and refunds (exact integer arithmetic). */
export function computeClosureTotals(
  sales: readonly ClosingSale[],
  refunds: readonly ClosingRefund[],
  abandonedCount = 0,
): ClosureTotals {
  return closureOfZ(computeZ({ sales, refunds, openingFloatMicros: 0, abandonedCount }));
}

function closureOfZ(z: ZTotals | ClosureTotals): ClosureTotals {
  return {
    salesCount: z.salesCount,
    refundsCount: z.refundsCount,
    abandonedCount: z.abandonedCount,
    salesTotalMicros: z.salesTotalMicros,
    refundsTotalMicros: z.refundsTotalMicros,
    netTotalMicros: z.netTotalMicros,
    byMethod: z.byMethod.map((m) => ({ ...m })),
    byVat: z.byVat.map((v) => ({ ...v })),
  };
}

/** Month or year totals from the Z totals of the days (or months) they contain. */
export function sumClosureTotals(parts: readonly (ZTotals | ClosureTotals)[]): ClosureTotals {
  let salesCount = 0;
  let refundsCount = 0;
  let abandonedCount = 0;
  let sales = 0n;
  let refunds = 0n;
  const method = new Map<PaymentMethod, { s: bigint; r: bigint }>();
  const vat = new Map<number, { ht: bigint; vat: bigint; ttc: bigint }>();
  for (const p of parts) {
    salesCount += p.salesCount;
    refundsCount += p.refundsCount;
    abandonedCount += p.abandonedCount;
    sales += BigInt(p.salesTotalMicros);
    refunds += BigInt(p.refundsTotalMicros);
    for (const m of p.byMethod) {
      const cur = method.get(m.method) ?? { s: 0n, r: 0n };
      cur.s += BigInt(m.salesMicros);
      cur.r += BigInt(m.refundsMicros);
      method.set(m.method, cur);
    }
    for (const v of p.byVat) {
      const cur = vat.get(v.vatBps) ?? { ht: 0n, vat: 0n, ttc: 0n };
      cur.ht += BigInt(v.baseHtMicros);
      cur.vat += BigInt(v.vatMicros);
      cur.ttc += BigInt(v.ttcMicros);
      vat.set(v.vatBps, cur);
    }
  }
  return {
    salesCount,
    refundsCount,
    abandonedCount,
    salesTotalMicros: fromBigInt(sales),
    refundsTotalMicros: fromBigInt(refunds),
    netTotalMicros: fromBigInt(sales - refunds),
    byMethod: METHODS.filter((m) => method.has(m)).map((m) => {
      const cur = method.get(m) as { s: bigint; r: bigint };
      return {
        method: m,
        salesMicros: fromBigInt(cur.s),
        refundsMicros: fromBigInt(cur.r),
        netMicros: fromBigInt(cur.s - cur.r),
      };
    }),
    byVat: [...vat.keys()]
      .sort((a, b) => a - b)
      .map((k) => {
        const v = vat.get(k) as { ht: bigint; vat: bigint; ttc: bigint };
        return {
          vatBps: k as Bps,
          baseHtMicros: fromBigInt(v.ht),
          vatMicros: fromBigInt(v.vat),
          ttcMicros: fromBigInt(v.ttc),
        };
      }),
  };
}

/**
 * Advance the perpetual grand totals by one closed period (or one ticket). Running, never
 * reset: every component only grows. Throws on negative counts or amounts.
 */
export function addToGrandTotals(
  prev: GrandTotals | null | undefined,
  delta: {
    salesCount: number;
    refundsCount: number;
    salesTotalMicros: number;
    refundsTotalMicros: number;
  },
): GrandTotals {
  const p = prev ?? EMPTY_GRAND_TOTALS;
  for (const v of [
    delta.salesCount,
    delta.refundsCount,
    delta.salesTotalMicros,
    delta.refundsTotalMicros,
  ]) {
    if (!Number.isSafeInteger(v) || v < 0) throw new RangeError('Grand total delta must be >= 0');
  }
  const sales = BigInt(p.salesTotalMicros) + BigInt(delta.salesTotalMicros);
  const refunds = BigInt(p.refundsTotalMicros) + BigInt(delta.refundsTotalMicros);
  return {
    salesCount: p.salesCount + delta.salesCount,
    refundsCount: p.refundsCount + delta.refundsCount,
    salesTotalMicros: fromBigInt(sales),
    refundsTotalMicros: fromBigInt(refunds),
    netTotalMicros: fromBigInt(sales - refunds),
  };
}

/** Months (YYYY-MM) of a calendar year that have no closure yet. */
export function monthsMissing(year: string, closedMonths: readonly string[]): string[] {
  const done = new Set(closedMonths);
  const out: string[] = [];
  for (let m = 1; m <= 12; m++) {
    const key = `${year}-${String(m).padStart(2, '0')}`;
    if (!done.has(key)) out.push(key);
  }
  return out;
}
