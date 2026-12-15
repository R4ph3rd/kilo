import { centsToInput, centsToMicros, microsToCents, parseCents } from '@kilo/design-system';
import { parisDay } from '@kilo/db';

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

/** Accepts JJ/MM/AAAA or YYYY-MM-DD. Empty gives ''. Anything else gives null. */
export function isoFromFr(text: string): string | null {
  const s = text.trim();
  if (s === '') return '';
  const m = FR_DATE.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return ISO_DATE.test(s) ? s : null;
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

/** Thousandths to a French decimal, trailing zeros trimmed, with its unit. Integer arithmetic only. */
export function fmtQty(milli: number, unit: 'kg' | 'piece'): string {
  const abs = Math.abs(milli);
  const frac = String(abs % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '');
  const num = `${milli < 0 ? '-' : ''}${Math.floor(abs / 1000)}${frac ? ',' + frac : ''}`;
  return unit === 'kg' ? `${num} kg` : `${num} ${abs === 1000 ? 'pièce' : 'pièces'}`;
}

export const microsToInput = (micros: number): string => centsToInput(microsToCents(micros));
export const inputToMicros = (text: string): number => centsToMicros(parseCents(text));
