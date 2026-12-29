// Row builders: mapped cells to typed values. Unmapped columns are never read.
import { micros } from '../money.js';
import { isItemCode } from '../pos/settings.js';
import { bps } from '../quantity.js';
import type {
  ColumnMapping,
  CsvRow,
  ImportField,
  ImportIssue,
  ImportIssueCode,
  ParsedCsv,
  ProductRow,
  ReferenceRow,
  StockRow,
  SupplierLink,
  SupplierRow,
} from './types.js';
import {
  isDayMonthAmbiguous,
  parseAllergens,
  parseDlcKind,
  parseFrenchDate,
  parseGtin,
  parseKind,
  parsePriceMicros,
  parseScaled,
  parseUnit,
  parseVatBps,
  showsMonthFirstDate,
  type Parsed,
} from './values.js';

type Severity = ImportIssue['severity'];

class Reader {
  readonly issues: ImportIssue[] = [];
  constructor(
    private readonly csv: ParsedCsv,
    private readonly mapping: ColumnMapping,
    readonly file: string,
    private readonly row: CsvRow,
  ) {
    if (row.cells.slice(csv.headers.length).some((c) => c.trim() !== ''))
      this.issue('extra_cells', 'error');
    for (const i of csv.issues)
      if (i.line === row.line) this.issues.push({ ...i, file: this.file });
  }

  issue(code: ImportIssueCode, severity: Severity, field?: ImportField): void {
    const i = field === undefined ? undefined : this.mapping[field];
    this.issues.push({
      file: this.file,
      line: this.row.line,
      column: i === undefined ? null : (this.csv.headers[i] ?? null),
      code,
      severity,
    });
  }

  text(field: ImportField): string | undefined {
    const i = this.mapping[field];
    const v = i === undefined ? '' : (this.row.cells[i] ?? '').trim();
    return v === '' ? undefined : v;
  }

  read<T>(
    field: ImportField,
    parse: (s: string) => Parsed<T>,
    severity: Severity = 'warning',
  ): T | undefined {
    const s = this.text(field);
    if (s === undefined) return undefined;
    const r = parse(s);
    if (r.ok) return r.value;
    this.issue(r.code, severity, field);
    return undefined;
  }
}

/** Drops the absent values, so that « not mapped » and « empty » are both a missing key. */
function compact<T extends object>(o: { [K in keyof T]: T[K] | undefined }): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

function build<T>(
  csv: ParsedCsv,
  mapping: ColumnMapping,
  file: string,
  one: (r: Reader, line: number) => T | null,
): T[] {
  return csv.rows.flatMap((row) => {
    const out = one(new Reader(csv, mapping, file, row), row.line);
    return out === null ? [] : [out];
  });
}

const idText = (r: Reader, field: ImportField): string | undefined => {
  const v = r.text(field);
  // An identifier turned into « 3,01762E+12 » has lost digits: it identifies nothing.
  if (v !== undefined && /^\d+([.,]\d+)?[eE]\+?\d+$/.test(v)) {
    r.issue('scientific_notation', 'error', field);
    return undefined;
  }
  return v;
};

const itemCodeOf = (r: Reader): string | undefined =>
  r.read('itemCode', (s) =>
    isItemCode(s) ? { ok: true, value: s } : { ok: false, code: 'invalid_item_code' },
  );

const cents = (s: string): Parsed<ReturnType<typeof micros>> => {
  const p = parsePriceMicros(s);
  return p.ok && p.value % 10_000 !== 0 ? { ok: false, code: 'price_not_cents' } : p;
};

const positive = (s: string): Parsed<number> => {
  const p = parseScaled(s, 3);
  return p.ok && p.value <= 0 ? { ok: false, code: 'negative_value' } : p;
};

function supplierLink(r: Reader): {
  [K in keyof Required<SupplierLink>]: SupplierLink[K] | undefined;
} {
  return {
    supplierExternalId: idText(r, 'supplierExternalId'),
    supplierName: r.text('supplierName'),
    supplierCode: idText(r, 'supplierCode'),
    purchasePriceHtMicros: r.read('purchasePriceHt', parsePriceMicros),
    packSizeGrams: r.read('packSizeKg', positive),
    packSizeUnits: r.read('packSizeUnits', positive),
  };
}

export function buildSupplierRows(
  csv: ParsedCsv,
  mapping: ColumnMapping,
  file: string,
): SupplierRow[] {
  return build(csv, mapping, file, (r, line) => {
    const siret = r.read('siret', (s) => {
      const v = s.replace(/\s/g, '');
      return /^\d{14}$/.test(v) ? { ok: true, value: v } : { ok: false, code: 'invalid_siret' };
    });
    const leadTimeDays = r.read('leadTimeDays', (s) =>
      /^\d{1,4}$/.test(s) ? { ok: true, value: Number(s) } : { ok: false, code: 'invalid_number' },
    );
    const name = r.text('name');
    if (name === undefined) r.issue('missing_value', 'error', 'name');
    return compact<SupplierRow>({
      file,
      line,
      issues: r.issues,
      externalId: idText(r, 'externalId'),
      name,
      siret,
      leadTimeDays,
    });
  });
}

export function buildProductRows(
  csv: ParsedCsv,
  mapping: ColumnMapping,
  file: string,
): ProductRow[] {
  return build(csv, mapping, file, (r, line) => {
    const vat = r.read('vatRate', parseVatBps, 'error');
    const allergens = r.text('allergens');
    return compact<ProductRow>({
      file,
      line,
      issues: r.issues,
      externalId: idText(r, 'externalId'),
      name: r.text('name'),
      category: r.text('category'),
      kind: r.read('kind', parseKind),
      saleUnit: r.read('unit', parseUnit, 'error'),
      vatBps: vat === undefined ? undefined : bps(vat),
      allergens: allergens === undefined ? undefined : parseAllergens(allergens),
      origin: r.text('origin'),
      dlcKind: r.read('dlcKind', parseDlcKind),
      itemCode: itemCodeOf(r),
      gtin: r.read('gtin', parseGtin),
      sellingPriceTtcMicros: r.read('sellingPriceTtc', (s) => {
        const p = cents(s);
        return p.ok && p.value === 0 ? { ok: false, code: 'missing_value' } : p;
      }),
      ...supplierLink(r),
    });
  });
}

export function buildReferenceRows(
  csv: ParsedCsv,
  mapping: ColumnMapping,
  file: string,
): ReferenceRow[] {
  return build(csv, mapping, file, (r, line) =>
    compact<ReferenceRow>({
      file,
      line,
      issues: r.issues,
      externalId: idText(r, 'externalId'),
      productExternalId: idText(r, 'productExternalId'),
      gtin: r.read('gtin', parseGtin),
      itemCode: itemCodeOf(r),
      ...supplierLink(r),
    }),
  );
}

/**
 * A row with an empty quantity carries no stock and gives no row. In a file that shows a
 * month-first expiry date, a date readable both ways is not guessed: it is dropped.
 */
export function buildStockRows(csv: ParsedCsv, mapping: ColumnMapping, file: string): StockRow[] {
  const column = mapping.expiry;
  const monthFirst =
    column !== undefined && showsMonthFirstDate(csv.rows.map((row) => row.cells[column] ?? ''));
  return build(csv, mapping, file, (r, line) => {
    if (r.text('quantity') === undefined) return null;
    const written = r.text('expiry');
    let expiry: string | undefined;
    if (monthFirst && written !== undefined && isDayMonthAmbiguous(written))
      r.issue('ambiguous_date', 'warning', 'expiry');
    else expiry = r.read('expiry', parseFrenchDate);
    return compact<StockRow>({
      file,
      line,
      issues: r.issues,
      externalId: idText(r, 'externalId'),
      gtin: r.read('gtin', parseGtin),
      itemCode: itemCodeOf(r),
      name: r.text('name'),
      saleUnit: r.read('unit', parseUnit, 'error'),
      quantity: r.read('quantity', (s) => parseScaled(s, 3), 'error'),
      lotNumber: r.text('lotNumber'),
      expiry,
      expiryText: expiry === undefined ? written : undefined,
      expiryKind: r.read('dlcKind', parseDlcKind),
    });
  });
}
