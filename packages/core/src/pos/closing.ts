// FISCAL: Z closing totals. Changes here need human review.
import { fromBigInt, type Micros } from '../money.js';
import type { Bps } from '../quantity.js';
import type { PaymentMethod, VatBreakdownLine } from '../types/entities.js';

export interface ClosingSale {
  totalMicros: number;
  payments: { method: PaymentMethod; amountMicros: number }[];
  changeMicros?: number;
  vat?: { vatBps: number; baseHtMicros: number; vatMicros: number; ttcMicros: number }[];
  cancelledLines?: unknown[];
}

export interface ClosingRefund {
  totalMicros: number;
  /** Defaults to cash when absent (events written before the method was recorded). */
  method?: PaymentMethod;
  vat?: { vatBps: number; baseHtMicros: number; vatMicros: number; ttcMicros: number }[];
}

export interface ZTotals {
  salesCount: number;
  refundsCount: number;
  abandonedCount: number;
  cancelledLinesCount: number;
  salesTotalMicros: Micros;
  refundsTotalMicros: Micros;
  netTotalMicros: Micros;
  /** Money kept per method: payments minus change (cash) minus refunds. */
  byMethod: {
    method: PaymentMethod;
    salesMicros: Micros;
    refundsMicros: Micros;
    netMicros: Micros;
  }[];
  /** Sales minus refunds, per VAT rate. */
  byVat: VatBreakdownLine[];
  openingFloatMicros: Micros;
  /** Opening float + cash sales (net of change) - cash refunds. */
  cashExpectedMicros: Micros;
}

export interface ClosingInput {
  sales: readonly ClosingSale[];
  refunds: readonly ClosingRefund[];
  openingFloatMicros: number;
  abandonedCount?: number;
}

const METHODS: PaymentMethod[] = ['cash', 'card', 'cheque', 'voucher'];

export function computeZ(input: ClosingInput): ZTotals {
  const sales = new Map<PaymentMethod, bigint>();
  const refunds = new Map<PaymentMethod, bigint>();
  const vat = new Map<number, { ht: bigint; vat: bigint; ttc: bigint }>();
  const addVat = (rows: ClosingSale['vat'], sign: bigint) => {
    for (const v of rows ?? []) {
      const cur = vat.get(v.vatBps) ?? { ht: 0n, vat: 0n, ttc: 0n };
      cur.ht += sign * BigInt(v.baseHtMicros);
      cur.vat += sign * BigInt(v.vatMicros);
      cur.ttc += sign * BigInt(v.ttcMicros);
      vat.set(v.vatBps, cur);
    }
  };
  let salesTotal = 0n;
  let refundsTotal = 0n;
  let cancelled = 0;
  for (const s of input.sales) {
    salesTotal += BigInt(s.totalMicros);
    cancelled += s.cancelledLines?.length ?? 0;
    for (const p of s.payments)
      sales.set(p.method, (sales.get(p.method) ?? 0n) + BigInt(p.amountMicros));
    // Change is given back in cash.
    if (s.changeMicros) sales.set('cash', (sales.get('cash') ?? 0n) - BigInt(s.changeMicros));
    addVat(s.vat, 1n);
  }
  for (const r of input.refunds) {
    refundsTotal += BigInt(r.totalMicros);
    const m = r.method ?? 'cash';
    refunds.set(m, (refunds.get(m) ?? 0n) + BigInt(r.totalMicros));
    addVat(r.vat, -1n);
  }
  const byMethod = METHODS.filter((m) => sales.has(m) || refunds.has(m)).map((method) => {
    const s = sales.get(method) ?? 0n;
    const r = refunds.get(method) ?? 0n;
    return {
      method,
      salesMicros: fromBigInt(s),
      refundsMicros: fromBigInt(r),
      netMicros: fromBigInt(s - r),
    };
  });
  const byVat: VatBreakdownLine[] = [...vat.keys()]
    .sort((a, b) => a - b)
    .map((k) => {
      const v = vat.get(k) as { ht: bigint; vat: bigint; ttc: bigint };
      return {
        vatBps: k as Bps,
        baseHtMicros: fromBigInt(v.ht),
        vatMicros: fromBigInt(v.vat),
        ttcMicros: fromBigInt(v.ttc),
      };
    });
  const cash = (sales.get('cash') ?? 0n) - (refunds.get('cash') ?? 0n);
  return {
    salesCount: input.sales.length,
    refundsCount: input.refunds.length,
    abandonedCount: input.abandonedCount ?? 0,
    cancelledLinesCount: cancelled,
    salesTotalMicros: fromBigInt(salesTotal),
    refundsTotalMicros: fromBigInt(refundsTotal),
    netTotalMicros: fromBigInt(salesTotal - refundsTotal),
    byMethod,
    byVat,
    openingFloatMicros: fromBigInt(BigInt(input.openingFloatMicros)),
    cashExpectedMicros: fromBigInt(BigInt(input.openingFloatMicros) + cash),
  };
}
