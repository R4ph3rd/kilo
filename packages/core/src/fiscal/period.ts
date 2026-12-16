// FISCAL: month and year closure from the Z sequence, late Z rule. Changes need human review.
import { fromBigInt, type Micros } from '../money.js';
import type { PaymentMethod, VatBreakdownLine } from '../types/entities.js';
import {
  addToGrandTotals,
  computeClosureTotals,
  EMPTY_GRAND_TOTALS,
  monthsMissing,
  sumClosureTotals,
  type ClosureTotals,
  type GrandTotals,
} from './totals.js';

/** Grand totals in the shape of the reference vectors (counts are not carried). */
export interface GrandTotalsAmounts {
  salesMicros: number;
  refundsMicros: number;
  netMicros: number;
}

export interface ClosedDay {
  /** Business day, YYYY-MM-DD (Europe/Paris). */
  businessDate: string;
  /** UTC ISO 8601 instant of the Z. */
  closedAt: string;
  tickets: {
    totalMicros: number;
    changeMicros?: number;
    payments: { method: PaymentMethod; amountMicros: number }[];
    vat?: VatBreakdownLine[];
  }[];
  refunds: {
    amountMicros: number;
    method?: PaymentMethod;
    vat?: VatBreakdownLine[];
  }[];
}

export interface DayZ {
  businessDate: string;
  late: boolean;
  ticketCount: number;
  refundCount: number;
  salesTotalMicros: number;
  refundsTotalMicros: number;
  netTotalMicros: number;
  grandTotals: GrandTotalsAmounts;
}

const parisMonth = (iso: string): string => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}`;
};

/** A Z is late when it was closed in a later Paris calendar month than its business day. */
export const isLateZ = (day: Pick<ClosedDay, 'businessDate' | 'closedAt'>): boolean =>
  parisMonth(day.closedAt) > day.businessDate.slice(0, 7);

const toGrand = (g: GrandTotalsAmounts): GrandTotals => ({
  ...EMPTY_GRAND_TOTALS,
  salesTotalMicros: g.salesMicros as Micros,
  refundsTotalMicros: g.refundsMicros as Micros,
  netTotalMicros: g.netMicros as Micros,
});
const fromGrand = (g: GrandTotals): GrandTotalsAmounts => ({
  salesMicros: g.salesTotalMicros,
  refundsMicros: g.refundsTotalMicros,
  netMicros: g.netTotalMicros,
});

const dayTotals = (day: ClosedDay, sales = true, refunds = true): ClosureTotals =>
  computeClosureTotals(
    sales ? day.tickets : [],
    refunds ? day.refunds.map((r) => ({ ...r, totalMicros: r.amountMicros })) : [],
  );

/** Grand totals after each Z, in Z sequence order, starting from the prior totals. */
export function grandTotalsAfterEachZ(
  prior: GrandTotalsAmounts,
  days: readonly ClosedDay[],
): { zs: DayZ[]; grandTotals: GrandTotalsAmounts } {
  let grand = toGrand(prior);
  const zs = days.map((day) => {
    const t = dayTotals(day);
    grand = addToGrandTotals(grand, t);
    return {
      businessDate: day.businessDate,
      late: isLateZ(day),
      ticketCount: t.salesCount,
      refundCount: t.refundsCount,
      salesTotalMicros: t.salesTotalMicros,
      refundsTotalMicros: t.refundsTotalMicros,
      netTotalMicros: t.netTotalMicros,
      grandTotals: fromGrand(grand),
    };
  });
  return { zs, grandTotals: fromGrand(grand) };
}

export interface PeriodClosureInput {
  closure: { kind: 'month' | 'year'; period: string };
  priorGrandTotals: GrandTotalsAmounts;
  days: readonly ClosedDay[];
  /** Month: every date needing a Z. */
  openDays?: readonly string[];
  /** Periods already closed (months YYYY-MM or years YYYY). */
  closedPeriods?: readonly string[];
  /** Year: months already closed. */
  closedMonths?: readonly string[];
}

export interface PeriodClosure {
  kind: 'month' | 'year';
  period: string;
  dayCount: number;
  lateZDates: string[];
  ticketCount: number;
  refundCount: number;
  salesTotalMicros: number;
  refundsTotalMicros: number;
  netTotalMicros: number;
  byVat: VatBreakdownLine[];
  byVatSales: VatBreakdownLine[];
  byVatRefunds: VatBreakdownLine[];
  byMethod: ClosureTotals['byMethod'];
  grandTotals: GrandTotalsAmounts;
  /** Year only: per month totals. */
  months?: {
    period: string;
    ticketCount: number;
    refundCount: number;
    salesTotalMicros: number;
    refundsTotalMicros: number;
    netTotalMicros: number;
  }[];
}

export type PeriodClosureResult =
  | PeriodClosure
  | { error: 'already_closed' }
  | { error: 'missing_z'; missingDates: string[] }
  | { error: 'months_not_closed'; missingPeriods: string[] };

const negate = (rows: VatBreakdownLine[]): VatBreakdownLine[] =>
  rows.map((r) => ({
    ...r,
    baseHtMicros: fromBigInt(-BigInt(r.baseHtMicros)),
    vatMicros: fromBigInt(-BigInt(r.vatMicros)),
    ttcMicros: fromBigInt(-BigInt(r.ttcMicros)),
  }));

/**
 * Close a month or a calendar year from the Z sequence. VAT is summed from the per-ticket and
 * per-refund rows (never re-extracted from the period total). Grand totals are those after the
 * last Z of the period, continuing from `priorGrandTotals` through every earlier day given.
 */
export function closePeriod(input: PeriodClosureInput): PeriodClosureResult {
  const { kind, period } = input.closure;
  if (input.closedPeriods?.includes(period)) return { error: 'already_closed' };
  const inPeriod = (d: string) => d.startsWith(period);
  const days = input.days.filter((d) => inPeriod(d.businessDate));
  if (kind === 'month') {
    const have = new Set(days.map((d) => d.businessDate));
    const missing = (input.openDays ?? []).filter((d) => !have.has(d));
    if (missing.length > 0) return { error: 'missing_z', missingDates: missing };
  } else {
    const missing = monthsMissing(period, input.closedMonths ?? []);
    if (missing.length > 0) return { error: 'months_not_closed', missingPeriods: missing };
  }
  const last = input.days.reduce((acc, d, i) => (inPeriod(d.businessDate) ? i : acc), -1);
  const grandTotals = grandTotalsAfterEachZ(
    input.priorGrandTotals,
    input.days.slice(0, last + 1),
  ).grandTotals;
  const net = sumClosureTotals(days.map((d) => dayTotals(d)));
  const result: PeriodClosure = {
    kind,
    period,
    dayCount: days.length,
    lateZDates: days.filter(isLateZ).map((d) => d.businessDate),
    ticketCount: net.salesCount,
    refundCount: net.refundsCount,
    salesTotalMicros: net.salesTotalMicros,
    refundsTotalMicros: net.refundsTotalMicros,
    netTotalMicros: net.netTotalMicros,
    byVat: net.byVat,
    byVatSales: sumClosureTotals(days.map((d) => dayTotals(d, true, false))).byVat,
    byVatRefunds: negate(sumClosureTotals(days.map((d) => dayTotals(d, false, true))).byVat),
    byMethod: net.byMethod,
    grandTotals,
  };
  if (kind === 'year') {
    result.months = monthsMissing(period, [])
      .map((m) => {
        const t = sumClosureTotals(
          days.filter((d) => d.businessDate.startsWith(m)).map((d) => dayTotals(d)),
        );
        return {
          period: m,
          ticketCount: t.salesCount,
          refundCount: t.refundsCount,
          salesTotalMicros: t.salesTotalMicros,
          refundsTotalMicros: t.refundsTotalMicros,
          netTotalMicros: t.netTotalMicros,
        };
      })
      .filter((m) => m.ticketCount > 0 || m.refundCount > 0);
  }
  return result;
}

/**
 * A Z arriving late (any hour) belongs to its business month. It is accepted until that month
 * (or its year) is closed, then refused.
 */
export function lateZAllowed(
  closedPeriods: readonly string[],
  businessDate: string,
): { accepted: true } | { error: 'month_already_closed' } {
  const closed =
    closedPeriods.includes(businessDate.slice(0, 7)) ||
    closedPeriods.includes(businessDate.slice(0, 4));
  return closed ? { error: 'month_already_closed' } : { accepted: true };
}
