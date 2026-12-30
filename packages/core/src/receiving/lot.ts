import type { DecodedScan } from './decode.js';

export interface InternalLotInput {
  /** YYYY-MM-DD (a time suffix is ignored). */
  date: string;
  supplierCode: string;
  productCode: string;
}

function sanitise(s: string, max: number, fallback: string): string {
  const clean = s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, max);
  return clean || fallback;
}

/** Stable internal lot id `YYYYMMDD-SUP-PROD`, uppercase, at most 20 characters. */
export function internalLotId(input: InternalLotInput): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(input.date);
  if (!m) throw new RangeError(`Invalid date for internal lot: "${input.date}"`);
  return `${m[1]}${m[2]}${m[3]}-${sanitise(input.supplierCode, 4, 'NA')}-${sanitise(input.productCode, 6, 'NA')}`;
}

export type LineIssueCode =
  | 'lot_required'
  | 'expiry_required'
  | 'expiry_kind_required'
  | 'bad_expiry_date'
  | 'bin_required'
  | 'quantity_not_positive'
  | 'price_negative'
  | 'expiry_before_reception';

export interface LineIssue {
  code: LineIssueCode;
  field:
    | 'lotNumber'
    | 'expiry'
    | 'expiryKind'
    | 'binId'
    | 'packCount'
    | 'netWeightGrams'
    | 'netUnits'
    | 'priceMicros';
}

export interface ReceivingLine {
  packCount: number;
  netWeightGrams?: number | null;
  netUnits?: number | null;
  priceMicros: number;
  lotNumber?: string | null;
  expiry?: string | null;
  expiryKind?: 'DLC' | 'DDM' | 'none' | null;
  /** The line is poured into a bulk bin. */
  toBin?: boolean;
  binId?: string | null;
  /** YYYY-MM-DD, used for the expiry warning. */
  receptionDate?: string | null;
}

export interface LineProduct {
  kind: 'packaged' | 'produce' | 'bulk';
}

export interface LineValidation {
  /** Blocking. */
  errors: LineIssue[];
  warnings: LineIssue[];
  /** True when the caller should generate an internal lot (produce without lot). */
  needsInternalLot: boolean;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a `YYYY-MM-DD` day that exists in the calendar (no 31 February, no month 13). */
export function isCalendarDate(s: string): boolean {
  const m = ISO_DATE.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === s;
}

export function validateLine(line: ReceivingLine, product: LineProduct): LineValidation {
  const errors: LineIssue[] = [];
  const warnings: LineIssue[] = [];
  const lot = (line.lotNumber ?? '').trim();
  const expiry = line.expiry ?? null;

  if (product.kind === 'packaged') {
    // Invariant 9.
    if (lot === '') errors.push({ code: 'lot_required', field: 'lotNumber' });
    if (expiry === null || expiry === '') errors.push({ code: 'expiry_required', field: 'expiry' });
    else if (line.expiryKind !== 'DLC' && line.expiryKind !== 'DDM') {
      errors.push({ code: 'expiry_kind_required', field: 'expiryKind' });
    }
  }
  if (expiry !== null && expiry !== '') {
    if (!isCalendarDate(expiry)) errors.push({ code: 'bad_expiry_date', field: 'expiry' });
    else if (
      line.receptionDate &&
      isCalendarDate(line.receptionDate) &&
      expiry < line.receptionDate
    ) {
      warnings.push({ code: 'expiry_before_reception', field: 'expiry' });
    }
  }
  if (product.kind === 'bulk' && line.toBin && !(line.binId ?? '').trim()) {
    errors.push({ code: 'bin_required', field: 'binId' });
  }
  if (!Number.isInteger(line.packCount) || line.packCount <= 0) {
    errors.push({ code: 'quantity_not_positive', field: 'packCount' });
  }
  if (
    line.netWeightGrams != null &&
    !(Number.isInteger(line.netWeightGrams) && line.netWeightGrams > 0)
  ) {
    errors.push({ code: 'quantity_not_positive', field: 'netWeightGrams' });
  }
  if (line.netUnits != null && !(Number.isInteger(line.netUnits) && line.netUnits > 0)) {
    errors.push({ code: 'quantity_not_positive', field: 'netUnits' });
  }
  if (!Number.isInteger(line.priceMicros) || line.priceMicros < 0) {
    errors.push({ code: 'price_negative', field: 'priceMicros' });
  }
  return { errors, warnings, needsInternalLot: product.kind === 'produce' && lot === '' };
}

/** Prefill a line from a decoded scan (lot, expiry, weight). */
export function lineFromScan(
  scan: DecodedScan,
): Pick<ReceivingLine, 'lotNumber' | 'expiry' | 'expiryKind' | 'netWeightGrams'> {
  return {
    lotNumber: scan.lot ?? null,
    expiry: scan.expiry?.date ?? null,
    expiryKind: scan.expiry?.kind ?? null,
    netWeightGrams: scan.netWeightGrams ?? null,
  };
}
