// Pickup slots. Opening hours are Europe/Paris wall-clock times; slots are UTC instants.
import type { OpeningHours, PickupRules, PickupSlot } from './types.js';

export const PICKUP_TIME_ZONE = 'Europe/Paris';

const MINUTE = 60_000;

interface Wall {
  y: number;
  m: number;
  d: number;
  h: number;
  min: number;
}

function wallFormat(tz: string): (ms: number) => Wall {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return (ms) => {
    const parts = fmt.formatToParts(new Date(ms));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    return { y: get('year'), m: get('month'), d: get('day'), h: get('hour'), min: get('minute') };
  };
}

/** UTC ms of a wall-clock time in the zone (two passes settle a daylight saving change). */
function toUtc(wallAsUtc: number, wall: (ms: number) => Wall): number {
  const offset = (ms: number) => {
    const w = wall(ms);
    return Date.UTC(w.y, w.m - 1, w.d, w.h, w.min) - ms;
  };
  const first = wallAsUtc - offset(wallAsUtc);
  return wallAsUtc - offset(first);
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$|^24:00$/;

/** Minutes after midnight, or null when not « HH:MM ». */
export function minutesOfDay(value: unknown): number | null {
  if (typeof value !== 'string' || !HHMM.test(value)) return null;
  const [h, m] = value.split(':');
  return Number(h) * 60 + Number(m);
}

/**
 * Slots that can still be booked at `now`: from today to `maxDaysAhead` days later, starting at
 * opening time every `slotMinutes`, ending at closing time at the latest, and starting at least
 * `minPrepMinutes` after `now`. Sorted by start. Invalid rules or hours give no slot.
 */
export function availableSlots(
  pickup: PickupRules,
  openingHours: OpeningHours,
  now: string,
  tz: string = PICKUP_TIME_ZONE,
): PickupSlot[] {
  const nowMs = Date.parse(now);
  const { slotMinutes, minPrepMinutes, maxDaysAhead } = pickup;
  if (
    Number.isNaN(nowMs) ||
    !Number.isSafeInteger(slotMinutes) ||
    slotMinutes < 5 ||
    !Number.isSafeInteger(minPrepMinutes) ||
    minPrepMinutes < 0 ||
    !Number.isSafeInteger(maxDaysAhead) ||
    maxDaysAhead < 0 ||
    maxDaysAhead > 60
  )
    return [];
  const wall = wallFormat(tz);
  const today = wall(nowMs);
  const earliest = nowMs + minPrepMinutes * MINUTE;
  const out: PickupSlot[] = [];
  for (let i = 0; i <= maxDaysAhead; i++) {
    const midnight = Date.UTC(today.y, today.m - 1, today.d + i);
    const weekday = (new Date(midnight).getUTCDay() + 6) % 7; // 0 = Monday
    const hours = openingHours[String(weekday)];
    if (!hours) continue;
    const open = minutesOfDay(hours[0]);
    const close = minutesOfDay(hours[1]);
    if (open === null || close === null) continue;
    for (let t = open; t + slotMinutes <= close; t += slotMinutes) {
      const start = toUtc(midnight + t * MINUTE, wall);
      if (start < earliest) continue;
      out.push({
        start: new Date(start).toISOString(),
        end: new Date(start + slotMinutes * MINUTE).toISOString(),
      });
    }
  }
  return out;
}
