import type { OrderSettings } from '@kilo/core';
import { t } from '../../i18n';

/** Monday "0" to Sunday "6". */
export const DAYS = ['0', '1', '2', '3', '4', '5', '6'] as const;

/** The form as typed. */
export interface OrderForm {
  slotMinutes: string;
  minPrepMinutes: string;
  maxDaysAhead: string;
  hours: Record<string, { open: boolean; from: string; to: string }>;
}

export function toForm(s: OrderSettings): OrderForm {
  return {
    slotMinutes: String(s.slotMinutes),
    minPrepMinutes: String(s.minPrepMinutes),
    maxDaysAhead: String(s.maxDaysAhead),
    hours: Object.fromEntries(
      DAYS.map((d) => {
        const h = s.openingHours[d];
        return [d, { open: !!h, from: h?.[0] ?? '09:00', to: h?.[1] ?? '19:00' }];
      }),
    ),
  };
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** First open day whose hours are not two `HH:MM` times, or null. */
export const badTimeDay = (f: OrderForm): string | null =>
  DAYS.find((d) => {
    const h = f.hours[d]!;
    return h.open && !(HHMM.test(h.from) && HHMM.test(h.to));
  }) ?? null;

/** A field that is not a whole number stays invalid for the core validator. */
const whole = (text: string): number => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : -1);

export function toSettings(f: OrderForm, enabled: boolean): OrderSettings {
  return {
    enabled,
    slotMinutes: whole(f.slotMinutes),
    minPrepMinutes: whole(f.minPrepMinutes),
    maxDaysAhead: whole(f.maxDaysAhead),
    openingHours: Object.fromEntries(
      DAYS.map((d) => {
        const h = f.hours[d]!;
        return [d, h.open ? ([h.from, h.to] as [string, string]) : null];
      }),
    ),
  };
}

/** The core validator's answer in French. */
export function problemMessage(problem: string): string {
  const day = /^openingHours\.([0-6])/.exec(problem);
  if (day) return t('orders.settings.err.hours', { day: t(`orders.settings.day.${day[1]!}`) });
  const field = problem.split(':')[0]!;
  return t(`orders.settings.err.${field}`);
}
