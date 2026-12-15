// FISCAL: business day and Z computation. Changes here need human review.
import { computeZ, type ZTotals } from '@kilo/core';
import { addDays, parisDay } from './dates.js';
import { dayKey, type KiloState } from './state.js';

/**
 * Business day (Europe/Paris) of an instant for a device: the calendar day of the instant,
 * moved to the next day only while that day is already closed by a Z. It depends on the
 * instant and on the closed days, never on how many Zs were done.
 */
export function businessDayAt(state: KiloState, deviceId: string, nowIso: string): string {
  let day = parisDay(nowIso);
  while (state.closures.has(dayKey(deviceId, day))) day = addDays(day, 1);
  return day;
}

/** Latest closed business day of the device, or null when it has never closed one. */
export function lastClosedDay(state: KiloState, deviceId: string): string | null {
  const prefix = dayKey(deviceId, '');
  let last: string | null = null;
  for (const key of state.closures.keys()) {
    if (!key.startsWith(prefix)) continue;
    const day = key.slice(prefix.length);
    if (last === null || day > last) last = day;
  }
  return last;
}

/**
 * Oldest unclosed business day of the device that has activity (sale, refund or abandoned
 * ticket), or the current business day when there is none.
 */
export function oldestUnclosedDay(state: KiloState, deviceId: string, nowIso: string): string {
  const current = businessDayAt(state, deviceId, nowIso);
  let oldest = current;
  const prefix = dayKey(deviceId, '');
  for (const map of [state.salesByDay, state.refundsByDay, state.abandonedByDay]) {
    for (const [key, list] of map) {
      if (!key.startsWith(prefix) || list.length === 0 || state.closures.has(key)) continue;
      const day = key.slice(prefix.length);
      if (day < oldest) oldest = day;
    }
  }
  return oldest;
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
