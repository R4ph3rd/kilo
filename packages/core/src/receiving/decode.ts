// Pure scan decoding: GTIN, GS1 element strings, internal bin QR, weighed labels.
// No I/O, no floats: weights and prices are integers.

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

export const MAX_SCAN_LENGTH = 128;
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

function aiOf(s: string, pos: number): { ai: string; fixed?: number; max?: number } | null {
  const two = s.slice(pos, pos + 2);
  if (/^310\d/.test(s.slice(pos, pos + 4))) return { ai: s.slice(pos, pos + 4), fixed: 6 };
  const f = FIXED_AI[two];
  if (f !== undefined) return { ai: two, fixed: f };
  const v = VARIABLE_AI[two];
  if (v !== undefined) return { ai: two, max: v };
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

function validInput(raw: string): boolean {
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    if (!((c >= 0x20 && c <= 0x7e) || c === 0x1d)) return false;
  }
  return raw.length > 0;
}

interface ElementPair {
  ai: string;
  value: string;
}

/** Parse an element string (GS-separated, no parentheses). */
function parseElements(s: string, errors: string[]): ElementPair[] {
  const out: ElementPair[] = [];
  let pos = 0;
  while (pos < s.length) {
    if (s[pos] === GS) {
      pos++;
      continue;
    }
    const def = aiOf(s, pos);
    if (!def) {
      errors.push('unknown_ai');
      return out;
    }
    pos += def.ai.length;
    let value: string;
    if (def.fixed !== undefined) {
      value = s.slice(pos, pos + def.fixed);
      if (value.length < def.fixed || value.includes(GS)) {
        errors.push(`bad_length_ai_${def.ai}`);
        return out;
      }
      pos += def.fixed;
    } else {
      let end = s.indexOf(GS, pos);
      if (end < 0) end = s.length;
      value = s.slice(pos, end);
      if (value.length === 0 || value.length > (def.max ?? 0)) {
        errors.push(`bad_length_ai_${def.ai}`);
        return out;
      }
      pos = end;
    }
    out.push({ ai: def.ai, value });
  }
  return out;
}

/** Parse "(01)...(10)..." human-readable form. */
function parseParenthesised(s: string, errors: string[]): ElementPair[] {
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
      errors.push('unknown_ai');
      return out;
    }
    if (
      def.fixed !== undefined
        ? value.length !== def.fixed
        : value.length === 0 || value.length > (def.max ?? 0)
    ) {
      errors.push(`bad_length_ai_${ai}`);
      return out;
    }
    out.push({ ai, value });
  }
  if (consumed !== s.length) errors.push('malformed_parenthesised');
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

const SYMBOLOGY = /^\][A-Za-z][0-9A-Za-z]/;

export function decodeScan(raw: string, options: DecodeOptions = {}): DecodedScan {
  const res: DecodedScan = { kind: 'unknown', raw, errors: [] };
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
  if (body.length === 0) {
    res.errors.push('empty');
    return res;
  }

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

  const gs1Symbology = symbology === ']C1' || symbology === ']d2' || symbology === ']Q3';

  // Parenthesised human-readable GS1.
  if (body.startsWith('(')) {
    applyElements(parseParenthesised(body, res.errors), res);
    return finishGs1(res);
  }

  const digitsOnly = /^\d+$/.test(body);
  const plainGtinLen = [8, 12, 13, 14].includes(body.length);
  if (digitsOnly && plainGtinLen && !(gs1Symbology && body.length > 14)) {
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
        delete res.gtin;
      }
    }
    return res;
  }

  // GS1 element string, possibly with HID-substituted separators.
  const startsAi = /^(01|02|00|10|11|13|15|16|17|21|30|37|20|310\d)/.test(body);
  if (startsAi && (gs1Symbology || digitsOnly || /^(01|10|17|15)/.test(body))) {
    let s = body;
    if (s.includes('<GS>')) s = s.split('<GS>').join(GS);
    // '|' and '~' are only separators in GS1 context.
    s = s.replace(/[|~]/g, GS);
    applyElements(parseElements(s, res.errors), res);
    return finishGs1(res);
  }

  // Anything else printable is a proprietary or QR code: usable only as an alias.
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
