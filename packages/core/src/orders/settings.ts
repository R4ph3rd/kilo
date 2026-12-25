// Online order settings, carried by a `settings.changed` event (JSON string value, last write wins).
import { minutesOfDay } from './slots.js';
import type { OpeningHours, OrderSettings } from './types.js';

export const ORDER_SETTINGS_KEY = 'orders.settings';

/** Provisional defaults: online orders are off until the manager switches them on. */
export const DEFAULT_ORDER_SETTINGS: OrderSettings = {
  enabled: false,
  slotMinutes: 30,
  minPrepMinutes: 120,
  maxDaysAhead: 3,
  openingHours: {},
};

export function validateOrderSettings(v: unknown): string | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return 'object';
  const s = v as Record<string, unknown>;
  const within = (x: unknown, min: number, max: number) =>
    Number.isSafeInteger(x) && (x as number) >= min && (x as number) <= max;
  if (typeof s.enabled !== 'boolean') return 'enabled: boolean';
  if (!within(s.slotMinutes, 5, 240)) return 'slotMinutes: integer in [5, 240]';
  if (!within(s.minPrepMinutes, 0, 10_080)) return 'minPrepMinutes: integer in [0, 10080]';
  if (!within(s.maxDaysAhead, 0, 60)) return 'maxDaysAhead: integer in [0, 60]';
  const h = s.openingHours;
  if (typeof h !== 'object' || h === null || Array.isArray(h)) return 'openingHours: object';
  for (const [day, value] of Object.entries(h as OpeningHours)) {
    if (!/^[0-6]$/.test(day)) return 'openingHours: days "0" (Monday) to "6"';
    if (value === null) continue;
    if (!Array.isArray(value) || value.length !== 2) return `openingHours.${day}: [open, close]`;
    const open = minutesOfDay(value[0]);
    const close = minutesOfDay(value[1]);
    if (open === null || close === null || open >= close)
      return `openingHours.${day}: « HH:MM », open before close`;
  }
  return undefined;
}

export const encodeOrderSettings = (s: OrderSettings): string => JSON.stringify(s);

/** Lenient decode of the setting value: anything invalid gives the defaults (orders off). */
export function decodeOrderSettings(value: unknown): OrderSettings {
  if (typeof value !== 'string') return DEFAULT_ORDER_SETTINGS;
  try {
    const raw: unknown = JSON.parse(value);
    return validateOrderSettings(raw) === undefined
      ? (raw as OrderSettings)
      : DEFAULT_ORDER_SETTINGS;
  } catch {
    return DEFAULT_ORDER_SETTINGS;
  }
}
