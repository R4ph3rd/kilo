// Pure scan decoding: GTIN, GS1 element strings and Digital Link URLs, internal bin QR, weighed
// labels, and the stable alias key of a scan. No I/O, no floats: weights and prices are integers.
import type { CodeType } from '../types/entities.js';

export type ScanKind = 'ean8' | 'ean13' | 'upca' | 'gtin14' | 'gs1' | 'qr' | 'internal' | 'unknown';

export type ExpiryKind = 'DLC' | 'DDM';

export interface DecodedExpiry {
  date: string;
  kind: ExpiryKind;
}

export interface EmbeddedValue {
  type: 'price' | 'weight';
  itemCode: string;
  /** Micro-euros for price, grams for weight. */
  value: number;
}

export interface DecodedScan {
  kind: ScanKind;
  /** GTIN normalised to 14 digits. */
  gtin?: string;
  lot?: string;
  expiry?: DecodedExpiry;
  netWeightGrams?: number;
  binId?: string;
  embedded?: EmbeddedValue;
  /** Set with `embedded`: the 13 digits with the amount zeroed and the check digit recomputed. */
  inStoreKey?: string;
  /** GS1 AIs that are read but drive nothing (240, 241, 9x, 4xx, 71x), by AI. */
  otherAis?: Record<string, string>;
  /** True for a GS1 Digital Link URL (`kind` is then 'gs1'). */
  digitalLink?: boolean;
  /**
   * True when something proves the text is GS1: a GS1 symbology identifier, an FNC1 or accepted
   * separator, the parenthesised form, a Digital Link, or a GTIN with a valid check digit in the
   * element string. Without it, a text that merely begins like an AI is a proprietary code.
   */
  gs1Evidence: boolean;
  /** Stable codes for things skipped without rejecting the scan. Absent when there are none. */
  warnings?: string[];
  raw: string;
  /** Stable error codes. Empty when the scan decoded cleanly. */
  errors: string[];
}

/**
 * Layout of weighed in-store labels, 13 characters:
 * '2' prefix digit, 'I' item code, 'P' price in cents or 'W' weight in grams, 'C' check digit.
 */
export interface WeighedLayout {
  pattern: string;
}

export const DEFAULT_PRICE_LAYOUT: WeighedLayout = { pattern: '2IIIIIPPPPPPC' };
export const WEIGHT_LAYOUT: WeighedLayout = { pattern: '2IIIIIWWWWWWC' };

export interface DecodeOptions {
  weighedLayout?: WeighedLayout;
}

export const MAX_SCAN_LENGTH = 512;
const GS = '\x1d';
const MICROS_PER_CENT = 10_000;

/** Variable-length AIs: max length. Fixed-length AIs: exact length. */
const FIXED_AI: Record<string, number> = {
  '00': 18,
  '01': 14,
  '02': 14,
  '11': 6,
  '13': 6,
  '15': 6,
  '16': 6,
  '17': 6,
  '20': 2,
};
const VARIABLE_AI: Record<string, number> = { '10': 20, '21': 20, '30': 8, '37': 8 };
/** AIs tolerated so that they never make a scan with a readable GTIN fail. */
const OTHER_FIXED_AI: Record<string, number> = { '402': 17, '422': 3, '424': 3, '426': 3 };
for (let ai = 410; ai <= 417; ai++) OTHER_FIXED_AI[String(ai)] = 13;
const OTHER_VARIABLE_AI: Record<string, number> = {
  '240': 30,
  '241': 30,
  '250': 30,
  '251': 30,
  '400': 30,
  '401': 30,
  '403': 30,
  '420': 20,
  '421': 12,
  '423': 15,
  '425': 15,
  '427': 3,
  '90': 30,
};
for (let ai = 710; ai <= 716; ai++) OTHER_VARIABLE_AI[String(ai)] = 20;
for (let ai = 91; ai <= 99; ai++) OTHER_VARIABLE_AI[String(ai)] = 90;

function isOtherAi(ai: string): boolean {
  return OTHER_FIXED_AI[ai] !== undefined || OTHER_VARIABLE_AI[ai] !== undefined;
}

function aiOf(s: string, pos: number): { ai: string; fixed?: number; max?: number } | null {
  const two = s.slice(pos, pos + 2);
  if (/^310\d/.test(s.slice(pos, pos + 4))) return { ai: s.slice(pos, pos + 4), fixed: 6 };
  const f = FIXED_AI[two];
  if (f !== undefined) return { ai: two, fixed: f };
  const v = VARIABLE_AI[two];
  if (v !== undefined) return { ai: two, max: v };
  for (const ai of [s.slice(pos, pos + 3), two]) {
    if (ai.length < 2) continue;
    const of = OTHER_FIXED_AI[ai];
    if (of !== undefined) return { ai, fixed: of };
    const ov = OTHER_VARIABLE_AI[ai];
    if (ov !== undefined) return { ai, max: ov };
  }
  return null;
}

export function gtinCheckDigitValid(digits: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(digits)) return false;
  let sum = 0;
  const body = digits.slice(0, -1);
  for (let i = 0; i < body.length; i++) {
    const d = body.charCodeAt(body.length - 1 - i) - 48;
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10 === digits.charCodeAt(digits.length - 1) - 48;
}

export function toGtin14(digits: string): string {
  return digits.padStart(14, '0');
}

function daysInMonth(y: number, m: number): number {
  if (m === 2) return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

/** YYMMDD to YYYY-MM-DD. Day 00 means last day of month. Null when invalid. */
export function parseGs1Date(yymmdd: string): string | null {
  if (!/^\d{6}$/.test(yymmdd)) return null;
  const y = 2000 + Number(yymmdd.slice(0, 2));
  const m = Number(yymmdd.slice(2, 4));
  let d = Number(yymmdd.slice(4, 6));
  if (m < 1 || m > 12) return null;
  const dim = daysInMonth(y, m);
  if (d === 0) d = dim;
  if (d > dim) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Control characters (GS excepted), lone surrogates and line separators are refused. */
function validInput(raw: string): boolean {
  // eslint-disable-next-line no-control-regex
  return raw.length > 0 && !/[^\P{Cc}\x1d]|\p{Cs}|\u2028|\u2029/u.test(raw);
}

interface ElementPair {
  ai: string;
  value: string;
}

function addWarning(res: DecodedScan, code: string): void {
  (res.warnings ??= []).push(code);
}

const hasValidGtin = (pairs: ElementPair[]): boolean =>
  pairs.some((p) => p.ai === '01' && gtinCheckDigitValid(p.value));

/**
 * Record a parse failure. Once a valid GTIN was read, an unknown AI, or a bad tolerated AI, only
 * stops the parsing: what follows is never guessed.
 */
function stop(res: DecodedScan, pairs: ElementPair[], code: string, tolerable: boolean): void {
  if (tolerable && hasValidGtin(pairs)) addWarning(res, code);
  else res.errors.push(code);
}

/** Parse an element string (GS-separated, no parentheses). */
function parseElements(s: string, res: DecodedScan): ElementPair[] {
  const out: ElementPair[] = [];
  let pos = 0;
  while (pos < s.length) {
    if (s[pos] === GS) {
      pos++;
      continue;
    }
    const def = aiOf(s, pos);
    if (!def) {
      stop(res, out, 'unknown_ai', true);
      return out;
    }
    pos += def.ai.length;
    let value: string;
    if (def.fixed !== undefined) {
      value = s.slice(pos, pos + def.fixed);
      if (value.length < def.fixed || value.includes(GS)) {
        stop(res, out, `bad_length_ai_${def.ai}`, isOtherAi(def.ai));
        return out;
      }
      pos += def.fixed;
    } else {
      let end = s.indexOf(GS, pos);
      if (end < 0) end = s.length;
      value = s.slice(pos, end);
      if (value.length === 0 || value.length > (def.max ?? 0)) {
        stop(res, out, `bad_length_ai_${def.ai}`, isOtherAi(def.ai));
        return out;
      }
      pos = end;
    }
    out.push({ ai: def.ai, value });
  }
  return out;
}

/** Parse "(01)...(10)..." human-readable form. */
function parseParenthesised(s: string, res: DecodedScan): ElementPair[] {
  const out: ElementPair[] = [];
  const re = /\((\d{2,4})\)([^(]*)/gy;
  let consumed = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    consumed = re.lastIndex;
    const ai = m[1] as string;
    const value = (m[2] as string).split(GS).join('');
    const def = aiOf(ai + value, 0);
    if (!def || def.ai !== ai) {
      stop(res, out, 'unknown_ai', true);
      return out;
    }
    if (
      def.fixed !== undefined
        ? value.length !== def.fixed
        : value.length === 0 || value.length > (def.max ?? 0)
    ) {
      stop(res, out, `bad_length_ai_${ai}`, isOtherAi(ai));
      return out;
    }
    out.push({ ai, value });
  }
  if (consumed !== s.length) res.errors.push('malformed_parenthesised');
  return out;
}

function applyElements(pairs: ElementPair[], res: DecodedScan): void {
  let dlc: string | undefined;
  let ddm: string | undefined;
  const seen = new Set<string>();
  for (const { ai, value } of pairs) {
    if (seen.has(ai)) {
      res.errors.push(`duplicate_ai_${ai}`);
      continue;
    }
    seen.add(ai);
    if (ai === '01') {
      if (!gtinCheckDigitValid(value)) res.errors.push('bad_check_digit');
      else res.gtin = value;
    } else if (ai === '10') {
      res.lot = value;
    } else if (ai === '17' || ai === '15') {
      const d = parseGs1Date(value);
      if (!d) res.errors.push(`bad_date_ai_${ai}`);
      else if (ai === '17') dlc = d;
      else ddm = d;
    } else if (/^310\d$/.test(ai)) {
      const decimals = Number(ai[3]);
      const n = Number(value);
      // value * 10^-decimals kg = value * 10^(3-decimals) g
      if (decimals <= 3) res.netWeightGrams = n * 10 ** (3 - decimals);
      else if (n % 10 ** (decimals - 3) === 0) res.netWeightGrams = n / 10 ** (decimals - 3);
      else res.errors.push('weight_not_integer_grams');
    } else if (isOtherAi(ai)) {
      (res.otherAis ??= {})[ai] = value;
    }
  }
  if (dlc) res.expiry = { date: dlc, kind: 'DLC' };
  else if (ddm) res.expiry = { date: ddm, kind: 'DDM' };
}

function decodeEmbedded(digits: string, layout: WeighedLayout): EmbeddedValue | null {
  const p = layout.pattern;
  if (p.length !== 13 || digits.length !== 13) return null;
  let item = '';
  let val = '';
  let type: 'price' | 'weight' | null = null;
  for (let i = 0; i < 13; i++) {
    const c = p[i];
    if (c === 'I') item += digits[i];
    else if (c === 'P' || c === 'W') {
      type = c === 'P' ? 'price' : 'weight';
      val += digits[i];
    }
  }
  if (!type || !item || !val) return null;
  const n = Number(val);
  return { type, itemCode: item, value: type === 'price' ? n * MICROS_PER_CENT : n };
}

/** The in-store EAN-13 without its amount: the same item gives the same 13 digits. */
function inStoreKeyOf(digits: string, pattern: string): string {
  let body = '';
  for (let i = 0; i < 12; i++) body += 'PW'.includes(pattern[i] as string) ? '0' : digits[i];
  for (let check = 0; check < 10; check++) {
    if (gtinCheckDigitValid(body + String(check))) return body + String(check);
  }
  return digits;
}

const SYMBOLOGY = /^\][A-Za-z][0-9A-Za-z]/;

const DIGITAL_LINK = /^https?:\/\/[^/?#\s]+\/01\/(\d+)(\/[^?#\s]*)?(?:\?([^#\s]*))?(?:#\S*)?$/i;

function percentDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Value of a Digital Link attribute, validated like the same AI in an element string. */
function linkValueValid(ai: string, value: string): boolean {
  const def = aiOf(ai, 0) as { fixed?: number; max?: number };
  if (!/^[ -~]+$/.test(value)) return false;
  return def.fixed !== undefined ? value.length === def.fixed : value.length <= (def.max ?? 0);
}

/** Fills `res` from a GS1 Digital Link URL. False when the text is not one. */
function decodeDigitalLink(url: string, res: DecodedScan): boolean {
  const m = DIGITAL_LINK.exec(url);
  if (!m) return false;
  const gtin = m[1] as string;
  if (![8, 12, 13, 14].includes(gtin.length)) return false;
  if (!gtinCheckDigitValid(gtin)) {
    addWarning(res, 'bad_check_digit');
    return false;
  }
  const pairs: ElementPair[] = [{ ai: '01', value: toGtin14(gtin) }];
  const attributes: [string, string][] = [];
  const path = (m[2] ?? '').split('/').slice(1);
  for (let i = 0; i + 1 < path.length; i += 2)
    attributes.push([path[i] as string, path[i + 1] as string]);
  for (const part of (m[3] ?? '').split('&')) {
    const eq = part.indexOf('=');
    if (eq > 0) attributes.push([part.slice(0, eq), part.slice(eq + 1)]);
  }
  for (const [ai, encoded] of attributes) {
    if (!(ai === '10' || ai === '15' || ai === '17' || /^310\d$/.test(ai) || isOtherAi(ai)))
      continue;
    const value = percentDecode(encoded);
    if (linkValueValid(ai, value)) pairs.push({ ai, value });
    else res.errors.push(`bad_length_ai_${ai}`);
  }
  applyElements(pairs, res);
  res.digitalLink = true;
  res.gs1Evidence = true;
  return true;
}

/** GS1 DataBar, on top of GS1-128, DataMatrix and GS1 QR: proof too, once an AI follows. */
const DATABAR = /^\]e[0-2]$/;

/**
 * The starts that can open an element string when no symbology identifier announces one. This is
 * only a candidate: `proven` asks for evidence before anything is read from it.
 */
function startsLikeElements(s: string): boolean {
  if (/^(0[12]\d{14}|00\d{18}|310\d{7})/.test(s)) return true;
  if (/^1[13567]\d{6}/.test(s) && parseGs1Date(s.slice(2, 8))) return true;
  if (s.startsWith('10')) {
    // eslint-disable-next-line no-control-regex
    const lot = s.slice(2).split(/[\x1d|~]/)[0] as string;
    if (/^[A-Za-z0-9][!-~]{0,19}$/.test(lot)) return true;
  }
  return false;
}

/** A GTIN (AI 01 or 02) with a valid check digit among the elements of the text. */
function carriesGtin(elements: string): boolean {
  const scratch: DecodedScan = { kind: 'unknown', raw: elements, errors: [], gs1Evidence: false };
  return parseElements(elements, scratch).some(
    (p) => (p.ai === '01' || p.ai === '02') && gtinCheckDigitValid(p.value),
  );
}

/**
 * The element string of a body without a leading GS, or null when nothing proves it is GS1.
 * '<GS>', '|' and '~' are separators only here, once the text is read as GS1.
 */
function proven(body: string, announced: boolean): string | null {
  const s = body.split('<GS>').join(GS);
  const elements = s.replace(/[|~]/g, GS);
  if (announced && aiOf(body, 0)) return elements;
  if (s.includes(GS) && aiOf(s, 0)) return elements;
  if (!startsLikeElements(s)) return null;
  return /[|~]/.test(s) || carriesGtin(elements) ? elements : null;
}

export function decodeScan(raw: string, options: DecodeOptions = {}): DecodedScan {
  const res: DecodedScan = { kind: 'unknown', raw, errors: [], gs1Evidence: false };
  if (typeof raw !== 'string' || raw.length === 0) {
    res.errors.push('empty');
    return res;
  }
  if (raw.length > MAX_SCAN_LENGTH) {
    res.errors.push('too_long');
    return res;
  }
  if (!validInput(raw)) {
    res.errors.push('invalid_chars');
    return res;
  }

  let body = raw;
  let symbology: string | null = null;
  if (SYMBOLOGY.test(body)) {
    symbology = body.slice(0, 3);
    body = body.slice(3);
  }
  const leadingGs = body.startsWith(GS);
  while (body.startsWith(GS)) body = body.slice(1);
  if (body.length === 0) {
    res.errors.push('empty');
    return res;
  }

  const gs1Symbology = symbology === ']C1' || symbology === ']d2' || symbology === ']Q3';
  const databar = symbology !== null && DATABAR.test(symbology);
  res.gs1Evidence = gs1Symbology || leadingGs;

  const internal = /^KILO-BIN:(.*)$/.exec(body);
  if (internal) {
    const id = internal[1] as string;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
      res.errors.push('bad_bin_id');
      return res;
    }
    res.kind = 'internal';
    res.binId = id;
    return res;
  }

  if (decodeDigitalLink(body, res)) return finishGs1(res);

  // Parenthesised human-readable GS1.
  if (/^\(\d{2,4}\)/.test(body)) {
    res.gs1Evidence = true;
    applyElements(parseParenthesised(body, res), res);
    return finishGs1(res);
  }

  const digitsOnly = /^\d+$/.test(body);
  const plainGtinLen = [8, 12, 13, 14].includes(body.length);
  if (digitsOnly && plainGtinLen && !leadingGs && !(gs1Symbology && body.length > 14)) {
    if (!gtinCheckDigitValid(body)) {
      res.errors.push('bad_check_digit');
      return res;
    }
    res.gtin = toGtin14(body);
    res.kind =
      body.length === 8
        ? 'ean8'
        : body.length === 12
          ? 'upca'
          : body.length === 13
            ? 'ean13'
            : 'gtin14';
    if (body.length === 13 && body.startsWith('2')) {
      const emb = decodeEmbedded(body, options.weighedLayout ?? DEFAULT_PRICE_LAYOUT);
      if (emb) {
        res.embedded = emb;
        res.inStoreKey = inStoreKeyOf(
          body,
          (options.weighedLayout ?? DEFAULT_PRICE_LAYOUT).pattern,
        );
        delete res.gtin;
      }
    }
    return res;
  }

  // GS1 element string, possibly with HID-substituted separators.
  const elements = leadingGs
    ? body.split('<GS>').join(GS).replace(/[|~]/g, GS)
    : proven(body, gs1Symbology || databar);
  if (elements !== null) {
    res.gs1Evidence = true;
    // eslint-disable-next-line no-control-regex
    if (!/^[\x1d -~]*$/.test(elements)) res.errors.push('invalid_chars');
    else applyElements(parseElements(elements, res), res);
    return finishGs1(res);
  }

  // Anything else is a proprietary or QR code: usable only as an alias.
  res.kind = 'qr';
  return res;
}

function finishGs1(res: DecodedScan): DecodedScan {
  if (res.errors.length > 0) {
    res.kind = 'unknown';
    return res;
  }
  res.kind = 'gs1';
  return res;
}

export interface AliasKey {
  /** What `code_alias.rawCode` should hold, and what a later scan is compared with. */
  key: string;
  codeType: CodeType;
  /**
   * In-store weighed label only: the 13 digits with the amount zeroed. It identifies the item,
   * not the code: a match through it alone is a suggestion, never a certain match.
   */
  weighedKey?: string;
}

const IDENTITY_AI = /^(240|241|9[1-9])$/;

function codeTypeOf(decoded: DecodedScan): CodeType {
  if (decoded.digitalLink || decoded.kind === 'qr') return 'QR';
  if (decoded.kind !== 'gs1') return 'EAN-13';
  if (decoded.raw.startsWith(']d2')) return 'DataMatrix';
  return decoded.raw.startsWith(']Q3') ? 'QR' : 'GS1-128';
}

/**
 * Stable identity to remember for a scan in receiving, or null when the scan has none (rejected,
 * Kilo's own bin and ticket codes, GS1 carrying only a lot, dates or quantities).
 */
export function aliasKey(decoded: DecodedScan): AliasKey | null {
  if (decoded.errors.length > 0 || decoded.kind === 'unknown' || decoded.kind === 'internal')
    return null;
  const codeType = codeTypeOf(decoded);
  // In-store code that fits the weighed layout: the exact digits are its identity (the same
  // digits may be a plain article number), the item part is only a hint.
  if (decoded.inStoreKey) {
    const key = decoded.raw.replace(SYMBOLOGY, '');
    return { key, codeType, weighedKey: decoded.inStoreKey };
  }
  if (decoded.gtin) {
    // In-store EAN-13 (prefix 2) with no weighed layout: its 13 digits, not a GTIN-14.
    const inStore = decoded.kind === 'ean13' && decoded.gtin.startsWith('02');
    return { key: inStore ? decoded.gtin.slice(1) : decoded.gtin, codeType };
  }
  if (decoded.kind === 'qr') {
    return decoded.raw.startsWith('KILO-TICKET:') ? null : { key: decoded.raw, codeType };
  }
  const ids = Object.entries(decoded.otherAis ?? {})
    .filter(([ai]) => IDENTITY_AI.test(ai))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  if (ids.length === 0) return null;
  return { key: ids.map(([ai, value]) => `(${ai})${value}`).join(''), codeType };
}
