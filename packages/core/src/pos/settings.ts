// Typed POS settings carried by `settings.changed` events (key/value, last write wins).
// Pure: no I/O.

/** Value of a `settings.changed` event: string, safe integer, boolean or null. */
export type SettingValue = string | number | boolean | null;

export const POS_PINNED_KEY = 'pos.pinned';
export const POS_WEIGHED_LAYOUT_KEY = 'pos.weighedLayout';
export const LOW_STOCK_PREFIX = 'lowStock:';

export const lowStockKey = (productId: string): string => `${LOW_STOCK_PREFIX}${productId}`;

/**
 * Pinned product ids (ordered) are stored as a JSON string (`'["p1","p2"]'`), because the event
 * guard only allows scalar values. Duplicates are dropped, first occurrence wins.
 */
export function encodePinned(ids: readonly string[]): string {
  return JSON.stringify([...new Set(ids)]);
}

/** Lenient decode: anything that is not a JSON array of non-empty strings gives an empty list. */
export function decodePinned(value: SettingValue | undefined): string[] {
  if (typeof value !== 'string') return [];
  try {
    const raw: unknown = JSON.parse(value);
    if (!Array.isArray(raw)) return [];
    return [...new Set(raw.filter((x): x is string => typeof x === 'string' && x !== ''))];
  } catch {
    return [];
  }
}

/**
 * A weighed-label pattern: 13 characters, digits for fixed prefix, `I` item code, `P` price in
 * cents or `W` weight in grams (not both), `C` check digit. Example `2IIIIIPPPPPPC`.
 */
export function isWeighedLayoutPattern(p: unknown): p is string {
  if (typeof p !== 'string' || !/^[0-9IPWC]{13}$/.test(p)) return false;
  if (!p.includes('I')) return false;
  return p.includes('P') !== p.includes('W');
}

/** The pattern when valid, else null. */
export function decodeWeighedLayout(value: SettingValue | undefined): string | null {
  return isWeighedLayoutPattern(value) ? value : null;
}

/** Low-stock threshold (milli-units or grams): non-negative integer, else 0. */
export function decodeLowStock(value: SettingValue | undefined): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}

/** In-store item code of a weighed label: 1 to 13 digits, compared as a string. */
export const isItemCode = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{1,13}$/.test(v);

/** Store parameters of the dynamic grid: JSON of `DynamicParams` (K-POS-022). */
export const POS_DYNAMIC_PARAMS_KEY = 'pos.dynamic.params';
