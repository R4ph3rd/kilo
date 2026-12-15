import { err, ok, type Result } from '../pos/result.js';
import { DEFAULT_PRICE_LAYOUT, type WeighedLayout } from '../receiving/decode.js';

const MICROS_PER_CENT = 10_000;

/** EAN-13 check digit for the first 12 digits. */
export function ean13CheckDigit(first12: string): string {
  if (!/^\d{12}$/.test(first12)) throw new RangeError('ean13CheckDigit needs 12 digits');
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += (first12.charCodeAt(i) - 48) * (i % 2 === 0 ? 1 : 3);
  return String((10 - (sum % 10)) % 10);
}

export type Ean13Error =
  | 'invalid_layout'
  | 'invalid_item_code'
  | 'invalid_value'
  | 'value_overflow'
  | 'price_not_whole_cents';

export interface EmbeddedEanInput {
  /** Store item code, digits only. Left-padded with zeros to the layout width. */
  itemCode: string;
  /** Micro-euros when the layout embeds a price (whole cents), grams when it embeds a weight. */
  value: number;
  layout?: WeighedLayout;
}

/**
 * Encode a 13-digit in-store EAN with the item code and a price (P) or weight (W) per the layout.
 * The inverse of decodeScan's embedded value. Weight is encoded unchanged (invariant 4).
 */
export function encodeEmbeddedEan13(input: EmbeddedEanInput): Result<string, Ean13Error> {
  const p = (input.layout ?? DEFAULT_PRICE_LAYOUT).pattern;
  if (!/^\d[IPWC]{12}$/.test(p) || !p.endsWith('C')) return err('invalid_layout');
  const itemW = [...p].filter((c) => c === 'I').length;
  const hasP = p.includes('P');
  const hasW = p.includes('W');
  if (itemW === 0 || hasP === hasW) return err('invalid_layout');
  if (!/^\d+$/.test(input.itemCode) || input.itemCode.length > itemW)
    return err('invalid_item_code');
  if (!Number.isSafeInteger(input.value) || input.value < 0) return err('invalid_value');
  let n = input.value;
  if (hasP) {
    if (n % MICROS_PER_CENT !== 0) return err('price_not_whole_cents');
    n = n / MICROS_PER_CENT;
  }
  const valW = [...p].filter((c) => c === 'P' || c === 'W').length;
  const valStr = String(n);
  if (valStr.length > valW) return err('value_overflow');
  const item = input.itemCode.padStart(itemW, '0');
  const val = valStr.padStart(valW, '0');
  let ii = 0;
  let vi = 0;
  let out = '';
  for (let i = 0; i < 12; i++) {
    const c = p[i] as string;
    if (c === 'I') out += item[ii++];
    else if (c === 'P' || c === 'W') out += val[vi++];
    else out += c;
  }
  return ok(out + ean13CheckDigit(out));
}
