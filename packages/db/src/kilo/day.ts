// FISCAL: business day and Z computation. Changes here need human review.
import { computeZ, type ZTotals } from '@kilo/core';
import { addDays, parisDay } from './dates.js';
import { dayKey, type KiloState } from './state.js';

/**
 * Business day (Europe/Paris) of an instant for a device: the calendar day, or the day after
 * the last Z when that day is already closed.
 */
export function businessDayAt(state: KiloState, deviceId: string, nowIso: string): string {
  const day = parisDay(nowIso);
  const last = state.lastClosedDay.get(deviceId);
  return last !== undefined && day <= last ? addDays(last, 1) : day;
}

/** Z totals of one device and business day, from the projection. */
export function computeDayZ(
  state: KiloState,
  deviceId: string,
  day: string,
  openingFloatMicros: number,
): ZTotals {
  const key = dayKey(deviceId, day);
  const sales = state.salesByDay.get(key) ?? [];
  const refunds = state.refundsByDay.get(key) ?? [];
  return computeZ({
    sales: sales.map(({ sale }) => ({
      totalMicros: sale.totalMicros,
      payments: sale.payments,
      ...(sale.changeMicros !== undefined ? { changeMicros: sale.changeMicros } : {}),
      ...(sale.vat ? { vat: sale.vat } : {}),
      ...(sale.cancelledLines ? { cancelledLines: sale.cancelledLines } : {}),
    })),
    refunds: refunds.map((r) => ({
      totalMicros: r.totalMicros,
      ...(r.method ? { method: r.method } : {}),
      ...(r.vat ? { vat: r.vat } : {}),
    })),
    openingFloatMicros,
    abandonedCount: (state.abandonedByDay.get(key) ?? []).length,
  });
}
