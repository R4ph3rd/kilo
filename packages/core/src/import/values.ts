// Readers of French spreadsheet values. No floats: decimals are handled as digit strings.
import { microsFromDecimal, type Micros } from '../money.js';
import { gtinCheckDigitValid } from '../receiving/decode.js';
import type { DlcKind, ProductKind, SaleUnit } from '../types/entities.js';
import type { ImportIssueCode } from './types.js';

export type Parsed<T> = { ok: true; value: T } | { ok: false; code: ImportIssueCode };
const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const ko = (code: ImportIssueCode): Parsed<never> => ({ ok: false, code });

/** Lower case, no accents, any other character as one space. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const SCIENTIFIC = /^-?\d+([.,]\d+)?[eE][+-]?\d+$/;

/**
 * A number with a decimal comma or point and thousands separators, as a canonical `-123.45`.
 * With both `.` and `,` the last one is the decimal mark; a single one is always decimal.
 */
export function parseDecimal(input: string): Parsed<string> {
  let s = input.replace(/[\s\u00a0\u202f]/g, '').replace(/(€|eur)$/i, '');
  if (SCIENTIFIC.test(s)) return ko('scientific_notation');
  const neg = s.startsWith('-');
  if (neg) s = s.slice(1);
  const last = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  let int = last < 0 ? s : s.slice(0, last);
  const frac = last < 0 ? '' : s.slice(last + 1);
  if (/[.,]/.test(int)) {
    const other = s[last] === ',' ? '.' : ',';
    const grouped = new RegExp(`^\\d{1,3}(\\${other}\\d{3})+$`);
    if (!grouped.test(int)) return ko('invalid_number');
    int = int.split(other).join('');
  }
  if (!/^\d+$/.test(int || '0') || !/^\d*$/.test(frac) || int + frac === '')
    return ko('invalid_number');
  const f = frac.replace(/0+$/, '');
  return ok(`${neg ? '-' : ''}${int || '0'}${f ? `.${f}` : ''}`);
}

/** Value times 10^scale as a safe integer; more decimals than `scale` are refused. */
export function parseScaled(input: string, scale: number): Parsed<number> {
  const d = parseDecimal(input);
  if (!d.ok) return d;
  const [int = '0', frac = ''] = d.value.replace('-', '').split('.');
  if (frac.length > scale) return ko('too_many_decimals');
  const n = Number(int + frac.padEnd(scale, '0'));
  if (!Number.isSafeInteger(n)) return ko('invalid_number');
  return ok(d.value.startsWith('-') && n !== 0 ? -n : n);
}

export function parsePriceMicros(input: string): Parsed<Micros> {
  const d = parseDecimal(input);
  if (!d.ok) return d;
  if (d.value.startsWith('-')) return ko('negative_value');
  if ((d.value.split('.')[1]?.length ?? 0) > 6) return ko('too_many_decimals');
  try {
    return ok(microsFromDecimal(d.value));
  } catch {
    return ko('invalid_number');
  }
}

/** « 5,5 », « 20 % » are percentages; a value below 1 (« 0,055 ») is a fraction. */
export function parseVatBps(input: string): Parsed<number> {
  const percentSign = input.includes('%');
  const d = parseScaled(input.replace('%', ''), 4);
  if (!d.ok) return ko('invalid_vat');
  const tenThousandths = d.value; // value x 10 000
  const fraction = !percentSign && tenThousandths < 10_000;
  if (!fraction && tenThousandths % 100 !== 0) return ko('invalid_vat');
  const bps = fraction ? tenThousandths : tenThousandths / 100;
  return bps >= 0 && bps <= 10_000 ? ok(bps) : ko('invalid_vat');
}

/** `dd/mm/yyyy` (also `-`, `.`, two-digit year in 2000) or ISO `yyyy-mm-dd`. */
export function parseFrenchDate(input: string): Parsed<string> {
  const s = input.trim();
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (r) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else {
    r = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{2}|\d{4})$/.exec(s);
    if (!r) return ko('invalid_date');
    [d, m, y] = [Number(r[1]), Number(r[3]), Number(r[4])];
    if (y < 100) y += 2000;
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d)
    return ko('invalid_date');
  return ok(date.toISOString().slice(0, 10));
}

/** First and second number of a `d/m/y` cell, with or without a time after it. */
function dayMonth(input: string): [number, number] | null {
  const m = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{2}|\d{4})(?:\s|T|$)/.exec(input.trim());
  return m ? [Number(m[1]), Number(m[3])] : null;
}

/** True when one of the cells can only be read month first (« 04/23/2027 »). */
export function showsMonthFirstDate(cells: readonly string[]): boolean {
  return cells.some((c) => {
    const p = dayMonth(c);
    return p !== null && p[0] <= 12 && p[1] > 12;
  });
}

/** True when the cell reads both day first and month first, as two different days. */
export function isDayMonthAmbiguous(input: string): boolean {
  const p = dayMonth(input);
  return p !== null && p[0] <= 12 && p[1] <= 12 && p[0] !== p[1];
}

/** A barcode: never rebuilt from scientific notation, check digit verified. */
export function parseGtin(input: string): Parsed<string> {
  const s = input.replace(/[\s\u00a0\u202f]/g, '');
  if (SCIENTIFIC.test(s)) return ko('scientific_notation');
  return /^(\d{8}|\d{12,14})$/.test(s) && gtinCheckDigitValid(s) ? ok(s) : ko('invalid_gtin');
}

const UNITS: Record<string, SaleUnit> = {
  kg: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  kilogramme: 'kg',
  kilogrammes: 'kg',
  piece: 'piece',
  pieces: 'piece',
  pce: 'piece',
  pc: 'piece',
  u: 'piece',
  un: 'piece',
  unite: 'piece',
  unites: 'piece',
};
export function parseUnit(input: string): Parsed<SaleUnit> {
  const u = UNITS[normalizeText(input)];
  return u ? ok(u) : ko('unsupported_unit');
}

const KINDS: [RegExp, ProductKind][] = [
  [/^(vrac|bulk)$/, 'bulk'],
  [/^(produce|primeur|fruits?|legumes?|fruits? (et )?legumes?)$/, 'produce'],
  [/^(packaged|emballe|preemballe|pre emballe|conditionne)s?$/, 'packaged'],
];
export function parseKind(input: string): Parsed<ProductKind> {
  const t = normalizeText(input);
  const hit = KINDS.find(([re]) => re.test(t));
  return hit ? ok(hit[1]) : ko('unknown_value');
}

export function parseDlcKind(input: string): Parsed<DlcKind> {
  const t = normalizeText(input);
  if (t === 'dlc') return ok('DLC');
  if (t === 'ddm' || t === 'dluo') return ok('DDM');
  if (t === 'aucune' || t === 'aucun' || t === 'sans') return ok('none');
  return ko('unknown_value');
}

/** `undefined` (« non renseigné ») unless the cell lists allergens or says there is none. */
export function parseAllergens(input: string): string[] | undefined {
  const t = normalizeText(input);
  if (/^(aucun|aucune|neant|sans)( allergenes?)?$/.test(t)) return [];
  if (/^(|non|nc|n c|nr|n a|inconnu|non renseigne|a renseigner|0|oui)$/.test(t)) return undefined;
  const list = input
    .split(/[,;/+|\n]/)
    .map((a) => a.trim())
    .filter((a) => a !== '');
  return list.length > 0 ? list : undefined;
}
