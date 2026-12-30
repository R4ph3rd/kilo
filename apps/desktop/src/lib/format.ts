import { centsToMicros, parseCents } from '@kilo/design-system';
import { parisDay } from '@kilo/db';
import { t } from '../i18n';

/** YYYY-MM-DD (or ISO timestamp) to JJ/MM/AAAA, Europe/Paris. */
export function frDate(iso: string): string {
  const d = parisDay(iso);
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}

/** Today in Europe/Paris as YYYY-MM-DD. */
export function todayParis(now: Date = new Date()): string {
  return parisDay(now.toISOString());
}

const FR_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function shapedDate(s: string): string | null {
  const m = FR_DATE.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return ISO_DATE.test(s) ? s : null;
}

function inCalendar(iso: string): boolean {
  const day = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso);
}

/**
 * Accepts JJ/MM/AAAA or YYYY-MM-DD. Empty gives ''. Anything else, a date that does not exist
 * (31/02) included, gives null.
 */
export function isoFromFr(text: string): string | null {
  const s = text.trim();
  if (s === '') return '';
  const iso = shapedDate(s);
  return iso !== null && inCalendar(iso) ? iso : null;
}

/** True when the text is written as a date that the calendar does not have. */
export function isImpossibleDate(text: string): boolean {
  const iso = shapedDate(text.trim());
  return iso !== null && !inCalendar(iso);
}

/** Decimal string (comma or dot, up to 3 decimals) to integer thousandths. Null when invalid or zero. */
export function parseMilli(text: string): number | null {
  const m = /^(\d+)(?:[,.](\d{1,3}))?$/.exec(text.trim());
  if (!m) return null;
  const n = Number(m[1]) * 1000 + Number(((m[2] ?? '') + '000').slice(0, 3));
  return n > 0 && Number.isSafeInteger(n) ? n : null;
}

/** Whole positive number from digits only. */
export function parseWhole(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const n = Number(text.trim());
  return n > 0 && Number.isSafeInteger(n) ? n : null;
}

/** Unit word from i18n: kg, or pièce (singular) and pièces. */
export function unitLabel(unit: 'kg' | 'piece', singular = false): string {
  if (unit === 'kg') return t('unit.kg');
  return t(singular ? 'unit.piece.one' : 'unit.piece.other');
}

/** Thousandths to a French decimal, trailing zeros trimmed, with its unit. Integer arithmetic only. */
export function fmtQty(milli: number, unit: 'kg' | 'piece'): string {
  const abs = Math.abs(milli);
  const frac = String(abs % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '');
  const num = `${milli < 0 ? '-' : ''}${Math.floor(abs / 1000)}${frac ? ',' + frac : ''}`;
  return `${num} ${unitLabel(unit, abs === 1000)}`;
}

const PRICE_MAX_INT_DIGITS = 9;
const PRICE_DECIMALS = 4;
/** Micro-euros per unit of the last kept decimal (4 decimals of a euro). */
const MICROS_PER_PRICE_STEP = 100;

export type PriceError = 'empty' | 'invalid' | 'negative' | 'decimals';
export type PriceResult = { ok: true; micros: number } | { ok: false; error: PriceError };

/**
 * Purchase price typed in euros (comma or dot, up to 4 decimals) to exact integer micro-euros.
 * Spaces are ignored (1 234,50). Empty, invalid, negative or over-precise input is refused:
 * nothing is rounded, truncated or turned into 0. Integer arithmetic only.
 */
export function parsePriceMicros(text: string): PriceResult {
  const sep = text.search(/[,.]/);
  const intPart = (sep < 0 ? text : text.slice(0, sep)).replace(/[\s\u00a0\u202f]/g, '');
  // Spaces group thousands only: any space after the decimal separator is invalid.
  const s = sep < 0 ? intPart : intPart + text.slice(sep).trimEnd();
  if (s === '') return { ok: false, error: 'empty' };
  if (s.startsWith('-')) return { ok: false, error: 'negative' };
  const m = /^(\d+)(?:[,.](\d+))?$/.exec(s);
  if (!m) return { ok: false, error: 'invalid' };
  const whole = m[1]!;
  const frac = m[2] ?? '';
  if (whole.length > PRICE_MAX_INT_DIGITS) return { ok: false, error: 'invalid' };
  if (frac.length > PRICE_DECIMALS) return { ok: false, error: 'decimals' };
  const steps = Number(whole) * 10 ** PRICE_DECIMALS + Number(frac.padEnd(PRICE_DECIMALS, '0'));
  return { ok: true, micros: steps * MICROS_PER_PRICE_STEP };
}

/**
 * Micro-euros to an editable euro string: at least 2 and at most 4 decimals, exact, so a price
 * shown and confirmed unchanged parses back to the same micros. Finer values keep all 6 digits.
 */
export function microsToInput(micros: number): string {
  const abs = Math.abs(micros);
  const whole = Math.floor(abs / 1_000_000);
  let frac = String(abs % 1_000_000).padStart(6, '0');
  while (frac.length > 2 && frac.endsWith('0')) frac = frac.slice(0, -1);
  return `${micros < 0 ? '-' : ''}${whole},${frac}`;
}

/** Euro amount typed at the till (payments, discounts, free amount) to micro-euros. */
export const inputToMicros = (text: string): number => centsToMicros(parseCents(text));

const PARIS_DATE_TIME = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** UTC ISO timestamp to `JJ/MM/AAAA HH:MM` in Europe/Paris (summer and winter time). */
export function frDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = Object.fromEntries(PARIS_DATE_TIME.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

/**
 * Low-stock threshold typed in grams (kg products) or units (piece products) to the stored
 * integer (grams or milli-units). Empty gives null (clears the threshold), invalid gives undefined.
 */
export function parseThreshold(text: string, unit: 'kg' | 'piece'): number | null | undefined {
  const s = text.trim();
  if (s === '') return null;
  if (!/^\d+$/.test(s)) return undefined;
  const n = Number(s) * (unit === 'kg' ? 1 : 1000);
  return Number.isSafeInteger(n) ? n : undefined;
}

/** Stored threshold (grams or milli-units) back to the typed digits. */
export function thresholdText(stored: number | undefined, unit: 'kg' | 'piece'): string {
  if (!stored) return '';
  return String(unit === 'kg' ? stored : Math.round(stored / 1000));
}
