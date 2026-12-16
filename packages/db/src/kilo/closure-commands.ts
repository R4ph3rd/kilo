// FISCAL: month and year closures, closure queries, device key. Changes here need human review.
import {
  canonicalClosure,
  closePeriod,
  monthsMissing,
  signRecord,
  type ClosedDay,
  type ClosureTotals,
  type EventDraft,
  type GrandTotals,
  type Id,
  type KiloEvent,
  type Micros,
  type PeriodClosure,
  type Signer,
  type UserRole,
} from '@kilo/core';
import type { EventStore } from '../event-store.js';
import { can, type Action } from '../users/roles.js';
import { addDays, parisDay } from './dates.js';
import { KiloError } from './errors.js';
import { dayKey, type KiloState } from './state.js';

export interface ClosureDeps {
  command<T>(fn: (s: KiloState) => Promise<T>): Promise<T>;
  emit(drafts: EventDraft[]): Promise<KiloEvent[]>;
  store: EventStore;
  makeId: () => Id;
  actor: string;
  clock: () => string;
  deviceId: string;
  role: (s: KiloState) => UserRole | null;
  signer?: Signer;
}

export interface ClosePeriodResult {
  event: KiloEvent;
  kind: 'month' | 'year';
  period: string;
  closure: PeriodClosure;
  grand: GrandTotals;
}

/** One closed Z, month or year of the device, with its signature status. */
export interface ClosureEntry {
  kind: 'day' | 'month' | 'year';
  /** YYYY-MM-DD, YYYY-MM or YYYY. */
  period: string;
  deviceId: string;
  at: string;
  status: 'closed';
  /** False for closures written before M4 (no signature). */
  signed: boolean;
  /** A Z closed in a later Paris calendar month than its business day. */
  late: boolean;
  salesCount: number;
  totalMicros: number;
  grand: GrandTotals | null;
  signature: string | null;
}

export interface OpenPeriod {
  kind: 'month' | 'year';
  period: string;
  /** The period is over (Paris today is after its last day). */
  ended: boolean;
  /** Month: business days with activity and no Z. */
  missingZDates: string[];
  /** Year: months not closed. */
  missingMonths: string[];
  /** Everything needed to close it now. */
  canClose: boolean;
}

export interface DeviceKeyInfo {
  deviceId: string;
  publicKeyJwk: Record<string, unknown>;
  algorithm: 'ECDSA-P256-SHA256';
  registeredAt: string;
  eventId: Id;
}

const lastDayOfMonth = (month: string): string => {
  const next = Number(month.slice(5, 7)) === 12 ? `${Number(month.slice(0, 4)) + 1}-01` : null;
  const first =
    next ?? `${month.slice(0, 5)}${String(Number(month.slice(5, 7)) + 1).padStart(2, '0')}`;
  return addDays(`${first}-01`, -1);
};

export function createClosureCommands(deps: ClosureDeps) {
  const { command, emit, store, actor, clock, deviceId } = deps;

  function need(s: KiloState, action: Action): void {
    const role = deps.role(s);
    if (!role || !can(role, action))
      throw new KiloError('forbidden', `${role ?? 'unknown role'} cannot ${action}`);
  }

  const closedPeriods = (s: KiloState): string[] =>
    [...s.periodClosures.values()].filter((r) => r.deviceId === deviceId).map((r) => r.period);

  /** Days closed by the device, in Z sequence order, with their tickets and refunds. */
  function closedDays(s: KiloState): ClosedDay[] {
    const out: ClosedDay[] = [];
    for (const [key, rec] of s.closures) {
      if (rec.deviceId !== deviceId) continue;
      const day = rec.payload.day;
      out.push({
        businessDate: day,
        closedAt: rec.at,
        tickets: (s.salesByDay.get(key) ?? []).map(({ sale }) => ({
          totalMicros: sale.totalMicros,
          payments: sale.payments,
          ...(sale.changeMicros !== undefined ? { changeMicros: sale.changeMicros } : {}),
          ...(sale.vat ? { vat: sale.vat } : {}),
          // not part of ClosedDay, but read by the Z rules; keeps the totals equal to the Z
          ...(sale.cancelledLines ? { cancelledLines: sale.cancelledLines } : {}),
        })),
        refunds: (s.refundsByDay.get(key) ?? []).map((r) => ({
          amountMicros: r.totalMicros,
          ...(r.method ? { method: r.method } : {}),
          ...(r.vat ? { vat: r.vat } : {}),
        })),
      });
    }
    return out;
  }

  /** Business days of `prefix` (a month or year) with activity but no Z. */
  function daysWithoutZ(s: KiloState, prefix: string): string[] {
    const out = new Set<string>();
    const pre = dayKey(deviceId, '');
    for (const map of [s.salesByDay, s.refundsByDay, s.abandonedByDay]) {
      for (const [key, list] of map) {
        if (!key.startsWith(pre) || list.length === 0 || s.closures.has(key)) continue;
        const day = key.slice(pre.length);
        if (day.startsWith(prefix)) out.add(day);
      }
    }
    return [...out].sort();
  }

  async function closeOne(
    kind: 'month' | 'year',
    period: string,
    s: KiloState,
  ): Promise<ClosePeriodResult> {
    need(s, 'period.close');
    if (!deps.signer)
      throw new KiloError('signer_required', 'closures are signed: the register key is missing');
    const valid =
      kind === 'month' ? /^\d{4}-(0[1-9]|1[0-2])$/.test(period) : /^\d{4}$/.test(period);
    if (!valid)
      throw new KiloError(
        'invalid_input',
        `period must be ${kind === 'month' ? 'YYYY-MM' : 'YYYY'}`,
      );
    const closed = closedPeriods(s);
    if (closed.includes(period))
      throw new KiloError('already_closed', `${kind} ${period} is already closed`);
    const today = parisDay(clock());
    const lastDay = kind === 'month' ? lastDayOfMonth(period) : `${period}-12-31`;
    if (today <= lastDay)
      throw new KiloError(
        'period_not_ended',
        `${kind} ${period} is not over yet (ends ${lastDay})`,
      );
    const days = closedDays(s);
    const res = closePeriod({
      closure: { kind, period },
      priorGrandTotals: { salesMicros: 0, refundsMicros: 0, netMicros: 0 },
      days,
      openDays: kind === 'month' ? daysWithoutZ(s, period) : [],
      closedPeriods: closed,
      closedMonths: closed.filter((p) => p.length === 7),
    });
    if ('error' in res) {
      if (res.error === 'missing_z')
        throw new KiloError(
          'missing_z',
          `Z missing for ${res.missingDates.join(', ')}`,
          undefined,
          { dates: res.missingDates },
        );
      if (res.error === 'months_not_closed')
        throw new KiloError(
          'months_not_closed',
          `months not closed: ${res.missingPeriods.join(', ')}`,
          undefined,
          { dates: res.missingPeriods },
        );
      throw new KiloError('already_closed', `${kind} ${period} is already closed`);
    }
    // grand totals (with counts) after the last Z of the period, from the projection
    let grand: GrandTotals | undefined;
    let abandoned = 0;
    for (const rec of s.closures.values()) {
      if (rec.deviceId !== deviceId || !rec.payload.day.startsWith(period)) continue;
      grand = rec.grandAfter ?? grand;
      abandoned += rec.payload.z?.abandonedCount ?? 0;
    }
    // FISCAL: a period without Z carries the grand totals forward (they are never reset)
    if (!grand) {
      for (const rec of s.closures.values()) {
        if (rec.deviceId !== deviceId || rec.payload.day.slice(0, period.length) >= period)
          continue;
        grand = rec.grandAfter ?? grand;
      }
    }
    grand ??= {
      salesCount: 0,
      refundsCount: 0,
      salesTotalMicros: res.grandTotals.salesMicros as Micros,
      refundsTotalMicros: res.grandTotals.refundsMicros as Micros,
      netTotalMicros: res.grandTotals.netMicros as Micros,
    };
    const totals: ClosureTotals = {
      salesCount: res.ticketCount,
      refundsCount: res.refundCount,
      abandonedCount: abandoned,
      salesTotalMicros: res.salesTotalMicros as Micros,
      refundsTotalMicros: res.refundsTotalMicros as Micros,
      netTotalMicros: res.netTotalMicros as Micros,
      byMethod: res.byMethod,
      byVat: res.byVat,
    };
    const head = await store.head();
    const body = {
      ...(kind === 'month' ? { month: period } : { year: period }),
      salesCount: res.ticketCount,
      totalMicros: res.salesTotalMicros as Micros,
      headHash: head.hash,
      totals,
      grand,
      deviceId,
    };
    const prevSignature = s.lastClosureSignature.get(deviceId) ?? '';
    const signature = await signRecord(deps.signer, canonicalClosure(kind, body), prevSignature);
    const [event] = await emit([
      {
        type: kind === 'month' ? 'month.closed' : 'year.closed',
        actor,
        payload: { ...body, signature, prevSignature },
      } as EventDraft,
    ]);
    return { event: event as KiloEvent, kind, period, closure: res, grand };
  }

  return {
    /**
     * FISCAL: close a month (YYYY-MM). Manager only. Refused when the month is already closed,
     * not over, or a business day with activity has no Z. Writes a signed `month.closed`.
     */
    closeMonth(period: string): Promise<ClosePeriodResult> {
      return command((s) => closeOne('month', period, s));
    },

    /** FISCAL: close a calendar year (YYYY) once its 12 months are closed. Manager only. */
    closeYear(year: string): Promise<ClosePeriodResult> {
      return command((s) => closeOne('year', year, s));
    },

    /** Every Z, month and year closure of the device, oldest first by closure order. */
    closures(): Promise<ClosureEntry[]> {
      return command(async (s) => {
        const out: ClosureEntry[] = [];
        for (const rec of s.closures.values()) {
          if (rec.deviceId !== deviceId) continue;
          const p = rec.payload;
          out.push({
            kind: 'day',
            period: p.day,
            deviceId,
            at: rec.at,
            status: 'closed',
            signed: Boolean(p.signature),
            late: parisDay(rec.at).slice(0, 7) > p.day.slice(0, 7),
            salesCount: p.salesCount,
            totalMicros: p.totalMicros,
            grand: p.grand ?? null,
            signature: p.signature ?? null,
          });
        }
        for (const rec of s.periodClosures.values()) {
          if (rec.deviceId !== deviceId) continue;
          const p = rec.payload;
          out.push({
            kind: rec.kind,
            period: rec.period,
            deviceId,
            at: rec.at,
            status: 'closed',
            signed: Boolean(p.signature),
            late: false,
            salesCount: p.salesCount,
            totalMicros: p.totalMicros,
            grand: p.grand ?? null,
            signature: p.signature ?? null,
          });
        }
        return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
      });
    },

    /**
     * Months and years that still need closing: from the first month with a Z or activity up to
     * the current month, and the years they belong to.
     */
    openPeriods(): Promise<OpenPeriod[]> {
      return command(async (s) => {
        const today = parisDay(clock());
        const months = new Set<string>([today.slice(0, 7)]);
        const pre = dayKey(deviceId, '');
        for (const rec of s.closures.values())
          if (rec.deviceId === deviceId) months.add(rec.payload.day.slice(0, 7));
        for (const map of [s.salesByDay, s.refundsByDay, s.abandonedByDay])
          for (const [key, list] of map)
            if (key.startsWith(pre) && list.length > 0)
              months.add(key.slice(pre.length, pre.length + 7));
        const closed = new Set(closedPeriods(s));
        const out: OpenPeriod[] = [];
        const years = new Set<string>();
        for (const m of [...months].sort()) {
          years.add(m.slice(0, 4));
          if (closed.has(m) || closed.has(m.slice(0, 4))) continue;
          const ended = today > lastDayOfMonth(m);
          const missingZDates = daysWithoutZ(s, m);
          out.push({
            kind: 'month',
            period: m,
            ended,
            missingZDates,
            missingMonths: [],
            canClose: ended && missingZDates.length === 0,
          });
        }
        for (const y of [...years].sort()) {
          if (closed.has(y)) continue;
          const missingMonths = monthsMissing(
            y,
            [...closed].filter((p) => p.length === 7),
          );
          out.push({
            kind: 'year',
            period: y,
            ended: today > `${y}-12-31`,
            missingZDates: [],
            missingMonths,
            canClose: today > `${y}-12-31` && missingMonths.length === 0,
          });
        }
        return out;
      });
    },

    /** The current registered public key of this device (null before the first command). */
    deviceKey(): Promise<DeviceKeyInfo | null> {
      return command(async (s) => {
        const keys = s.deviceKeys.get(deviceId);
        const k = keys?.[keys.length - 1];
        return k
          ? {
              deviceId,
              publicKeyJwk: k.publicKeyJwk,
              algorithm: k.algorithm,
              registeredAt: k.at,
              eventId: k.eventId,
            }
          : null;
      });
    },
  };
}
