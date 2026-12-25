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

const DAY = 24 * 60 * MINUTE;

/**
 * UTC ms of a wall-clock time in the zone. A time skipped by the spring change maps forward by the
 * length of the gap (02:30 becomes 03:30). A time repeated by the fall change has two instants:
 * `occurrence` picks one.
 */
function toUtc(
  wallAsUtc: number,
  wall: (ms: number) => Wall,
  occurrence: 'first' | 'last',
): number {
  const offset = (ms: number) => {
    const w = wall(ms);
    return Date.UTC(w.y, w.m - 1, w.d, w.h, w.min) - ms;
  };
  const before = offset(wallAsUtc - DAY);
  const real = [before, offset(wallAsUtc + DAY)]
    .map((o) => wallAsUtc - o)
    .filter((ms) => ms + offset(ms) === wallAsUtc);
  if (real.length === 0) return wallAsUtc - before;
  return occurrence === 'first' ? Math.min(...real) : Math.max(...real);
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
 * the opening instant and then every `slotMinutes` of elapsed (UTC) time, ending at the closing
 * instant at the latest, and starting at least `minPrepMinutes` after `now`. On the fall change the
 * day runs from the first occurrence of the opening time to the last occurrence of the closing
 * time, so both repeated hours are listed. Sorted by start. Invalid rules or hours give no slot.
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
    const opening = toUtc(midnight + open * MINUTE, wall, 'first');
    const closing = toUtc(midnight + close * MINUTE, wall, 'last');
    const length = slotMinutes * MINUTE;
    for (let start = opening; start + length <= closing; start += length) {
      if (start < earliest) continue;
      out.push({
        start: new Date(start).toISOString(),
        end: new Date(start + length).toISOString(),
      });
    }
  }
  return out;
}
