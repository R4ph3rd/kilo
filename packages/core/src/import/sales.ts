// Sales history of a former till (K-PLT-156). FISCAL: these are statistics, never Kilo tickets.
// Pure rules: mapping suggestion, row building, aggregation per Europe/Paris day. Every cell of a
// column that is not mapped is never read, so no customer, cashier or payment data gets through.
import { micros, type Micros } from '../money.js';
import { isItemCode } from '../pos/settings.js';
import type { Id, SaleUnit } from '../types/entities.js';
import { looksLikeCustomerData } from './mapping.js';
import type { CsvRow, ImportIssue, ImportIssueCode, ParsedCsv } from './types.js';
import {
  isDayMonthAmbiguous,
  normalizeText,
  parseDecimal,
  parseFrenchDate,
  parseGtin,
  parseScaled,
  parseUnit,
  parseVatBps,
  showsMonthFirstDate,
  type Parsed,
} from './values.js';

/** One day of one source is one event; this bounds its size (about 2 MB). */
export const MAX_SALES_ROWS_PER_DAY = 10_000;
const MAX_LABEL_LENGTH = 120;

export type SalesField =
  | 'date'
  | 'ticketId'
  | 'ticketCount'
  | 'externalId'
  | 'gtin'
  | 'itemCode'
  | 'name'
  | 'quantity'
  | 'unit'
  | 'totalTtc'
  | 'vatRate';

export type SalesColumnMapping = Partial<Record<SalesField, number>>;

export type SalesIssueCode = ImportIssueCode | 'ambiguous_date' | 'personal_data_column';

export type SalesIssue = Omit<ImportIssue, 'code'> & { code: SalesIssueCode };

export interface SalesMappingSuggestion {
  mapping: SalesColumnMapping;
  /** Customer columns (invariant 10): never proposed, and ignored if mapped by hand. */
  customerDataColumns: number[];
  /** Cashier and payment columns: not part of the history, ignored the same way. */
  excludedColumns: number[];
}

/** A line of the file: a ticket line, or a day total of one article. */
export interface SalesRow {
  file: string;
  line: number;
  /** Set on the first line of a file: tells apart two chosen files of the same name. */
  fileStart?: true;
  issues: SalesIssue[];
  /** Europe/Paris day, YYYY-MM-DD. */
  day?: string;
  /** Only used to count the tickets of a day; never stored. */
  ticketId?: string;
  ticketCount?: number;
  externalId?: string;
  gtin?: string;
  itemCode?: string;
  name?: string;
  /** Grams or milli-units (file value times 1000). Negative: refund. */
  quantity?: number;
  saleUnit?: SaleUnit;
  totalTtcMicros?: Micros;
  vatBps?: number;
}

export interface SalesImportInput {
  /** Name of the former till, e.g. `geskopro`. */
  source: string;
  /** All the files of one import: a day is replaced as a whole. */
  sales: SalesRow[];
}

/** One aggregated row of a `sales_history.imported` event. */
export interface SalesHistoryRow {
  /** Null: no product matches; the label keeps the revenue identified. */
  productId: Id | null;
  externalId?: string;
  label: string;
  /** Grams or milli-units, negative for a net refund. */
  quantity: number;
  unit: SaleUnit;
  totalTtcMicros: number;
  vatBps?: number;
}

const WORDS: [SalesField, string[]][] = [
  [
    'date',
    ['date de vente', 'date vente', 'date ticket', 'date et heure', 'date heure', 'date', 'jour'],
  ],
  ['ticketCount', ['nombre de tickets', 'nb tickets', 'tickets']],
  [
    'ticketId',
    ['numero de ticket', 'numero ticket', 'n de ticket', 'no ticket', 'ticket', 'piece comptable'],
  ],
  ['externalId', ['id article', 'id produit', 'code article', 'code produit']],
  ['gtin', ['code barres', 'code barre', 'code ean', 'ean13', 'ean', 'gtin', 'gencod']],
  ['itemCode', ['code balance', 'plu']],
  ['name', ['designation', 'libelle', 'nom produit', 'nom article', 'article', 'produit']],
  ['unit', ['unite de vente', 'unite vente', 'unite']],
  ['quantity', ['quantite vendue', 'quantite', 'qte', 'poids', 'qte vendue']],
  [
    'totalTtc',
    ['total ttc', 'montant ttc', 'ca ttc', 'total ligne ttc', 'prix total ttc', 'montant'],
  ],
  ['vatRate', ['taux de tva', 'taux tva', 'tva']],
];

const isCashierOrPayment = (header: string): boolean =>
  / (vendeur|vendeuse|caissier|caissiere|operateur|utilisateur|employe|serveur|paiement|reglement|encaissement|mode de paiement|carte|cheque|especes|banque) /.test(
    ` ${normalizeText(header)} `,
  );

export function suggestSalesMapping(headers: string[]): SalesMappingSuggestion {
  const normalized = headers.map(normalizeText);
  const customerDataColumns = headers.flatMap((h, i) => (looksLikeCustomerData(h) ? [i] : []));
  const excludedColumns = headers.flatMap((h, i) =>
    !customerDataColumns.includes(i) && isCashierOrPayment(h) ? [i] : [],
  );
  const taken = new Set<number>([...customerDataColumns, ...excludedColumns]);
  const mapping: SalesColumnMapping = {};
  for (const exact of [true, false]) {
    for (const [field, words] of WORDS) {
      if (mapping[field] !== undefined) continue;
      for (const w of words) {
        if (!exact && w.length < 3) continue;
        const i = normalized.findIndex(
          (h, n) => !taken.has(n) && (exact ? h === w : ` ${h} `.includes(` ${w} `)),
        );
        if (i >= 0) {
          mapping[field] = i;
          taken.add(i);
          break;
        }
      }
    }
  }
  return { mapping, customerDataColumns, excludedColumns };
}

const paris = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const DATE_TIME =
  /^(\S+?)(?:(?:\s+|T)(\d{1,2}[:h]\d{2}(?::\d{2}(?:[.,]\d+)?)?)\s*(Z|[+-]\d{2}:?\d{2})?)?$/;

/**
 * The Europe/Paris day of a date or date and time cell. A time without zone is Paris wall clock;
 * with `Z` or an offset the instant is converted.
 */
export function parseSaleDay(input: string): Parsed<string> {
  const m = DATE_TIME.exec(input.trim());
  if (!m) return { ok: false, code: 'invalid_date' };
  const [, date, time, zone] = m;
  const day = parseFrenchDate(date!);
  if (!day.ok || !time) return day;
  const [h = 99, min = 99] = time.split(/[:h]/).map((v) => Number(v.slice(0, 2)));
  if (h > 23 || min > 59) return { ok: false, code: 'invalid_date' };
  if (!zone) return day;
  const offset = zone === 'Z' ? 'Z' : `${zone.slice(0, 3)}:${zone.slice(-2)}`;
  const at = new Date(
    `${day.value}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00${offset}`,
  );
  return Number.isNaN(at.getTime())
    ? { ok: false, code: 'invalid_date' }
    : { ok: true, value: paris.format(at) };
}

/** Signed amount in micro-euros. */
function parseAmount(input: string): Parsed<Micros> {
  const d = parseDecimal(input);
  if (!d.ok) return d;
  const scaled = parseScaled(input, 6);
  return scaled.ok ? { ok: true, value: micros(scaled.value) } : scaled;
}

export function buildSalesRows(
  csv: ParsedCsv,
  mapping: SalesColumnMapping,
  file: string,
): SalesRow[] {
  const used: SalesColumnMapping = {};
  const refused: SalesIssue[] = [];
  for (const [field, i] of Object.entries(mapping) as [SalesField, number][]) {
    const header = csv.headers[i] ?? '';
    if (looksLikeCustomerData(header) || isCashierOrPayment(header))
      refused.push({
        file,
        line: 1,
        column: header,
        code: 'personal_data_column',
        severity: 'warning',
      });
    else used[field] = i;
  }
  const cell = (row: CsvRow, field: SalesField): string => {
    const i = used[field];
    return i === undefined ? '' : (row.cells[i] ?? '').trim();
  };
  // A file that shows month-first dates makes every date readable both ways ambiguous.
  const monthFirst = showsMonthFirstDate(csv.rows.map((row) => cell(row, 'date')));
  const fileIssues = new Map<number, SalesIssue[]>();
  for (const i of csv.issues) {
    const l = fileIssues.get(i.line) ?? [];
    l.push({ ...i, file });
    fileIssues.set(i.line, l);
  }

  return csv.rows.map((row, n) => {
    const out: SalesRow = { file, line: row.line, issues: [...(fileIssues.get(row.line) ?? [])] };
    if (n === 0) {
      out.fileStart = true;
      out.issues.push(...refused);
    }
    const issue = (code: SalesIssueCode, field: SalesField | null) => {
      const i = field === null ? undefined : used[field];
      out.issues.push({
        file,
        line: row.line,
        column: i === undefined ? null : (csv.headers[i] ?? null),
        code,
        severity: 'error',
      });
    };
    const read = <T>(field: SalesField, parse: (s: string) => Parsed<T>, required = false) => {
      const s = cell(row, field);
      if (s === '') {
        if (required) issue('missing_value', field);
        return undefined;
      }
      const r = parse(s);
      if (r.ok) return r.value;
      issue(r.code, field);
      return undefined;
    };
    const identifier = (field: SalesField): string | undefined => {
      const v = cell(row, field);
      if (/^\d+([.,]\d+)?[eE]\+?\d+$/.test(v)) {
        issue('scientific_notation', field);
        return undefined;
      }
      return v === '' ? undefined : v;
    };
    if (row.cells.slice(csv.headers.length).some((c) => c.trim() !== ''))
      issue('extra_cells', null);

    const day = read('date', parseSaleDay, true);
    if (monthFirst && isDayMonthAmbiguous(cell(row, 'date'))) issue('ambiguous_date', 'date');
    else if (day !== undefined) out.day = day;

    const set = <K extends keyof SalesRow>(k: K, v: SalesRow[K] | undefined) => {
      if (v !== undefined) out[k] = v;
    };
    set('totalTtcMicros', read('totalTtc', parseAmount, true));
    set(
      'quantity',
      read('quantity', (s) => parseScaled(s, 3), true),
    );
    set('saleUnit', read('unit', parseUnit));
    set('vatBps', read('vatRate', parseVatBps));
    set(
      'ticketCount',
      read('ticketCount', (s) =>
        /^\d{1,6}$/.test(s)
          ? { ok: true, value: Number(s) }
          : { ok: false, code: 'invalid_number' },
      ),
    );
    set('ticketId', cell(row, 'ticketId') || undefined);
    set('externalId', identifier('externalId'));
    // A bad barcode or balance code does not lose the revenue of the line.
    const soft = <T>(field: SalesField, parse: (s: string) => Parsed<T>): T | undefined => {
      const s = cell(row, field);
      if (s === '') return undefined;
      const r = parse(s);
      if (r.ok) return r.value;
      out.issues.push({
        file,
        line: row.line,
        column: csv.headers[used[field]!] ?? null,
        code: r.code,
        severity: 'warning',
      });
      return undefined;
    };
    set('gtin', soft('gtin', parseGtin));
    set(
      'itemCode',
      soft('itemCode', (s) =>
        isItemCode(s) ? { ok: true, value: s } : { ok: false, code: 'invalid_item_code' },
      ),
    );
    set('name', cell(row, 'name') || undefined);
    if (!out.externalId && !out.gtin && !out.itemCode && !out.name) issue('missing_value', 'name');
    return out;
  });
}

export interface SalesMatch {
  productId: Id;
  name: string;
  saleUnit: SaleUnit;
}

export interface SalesDayAggregate {
  day: string;
  /** Distinct ticket numbers, else the file's own count, else null. */
  ticketCount: number | null;
  rows: SalesHistoryRow[];
  totalTtcMicros: number;
  /** File lines behind the day. */
  lines: number;
}

export interface SalesRejectedLine {
  file: string;
  line: number;
  issues: SalesIssue[];
  /** Null when the amount itself could not be read. */
  totalTtcMicros: number | null;
}

export interface SalesUnmatchedArticle {
  label: string;
  externalId?: string;
  gtin?: string;
  itemCode?: string;
  unit: SaleUnit;
  quantity: number;
  totalTtcMicros: number;
  lines: number;
}

export interface SalesAggregation {
  /** Ascending by day, rows in a stable order independent of the file order. */
  days: SalesDayAggregate[];
  rejected: SalesRejectedLine[];
  /** Largest revenue first. */
  unmatched: SalesUnmatchedArticle[];
}

/** A row that counts: no error, and a day, a quantity and an amount. */
export const isAcceptedSalesRow = (
  row: SalesRow,
): row is SalesRow & { day: string; quantity: number; totalTtcMicros: Micros } =>
  !row.issues.some((i) => i.severity === 'error') &&
  row.day !== undefined &&
  row.quantity !== undefined &&
  row.totalTtcMicros !== undefined;

/** Identity of the article a line is about. */
export function salesArticleKey(row: SalesRow): string {
  return JSON.stringify([
    row.externalId ?? null,
    row.gtin ?? null,
    row.itemCode ?? null,
    row.name === undefined ? null : normalizeText(row.name),
  ]);
}

const smallest = (a: string | undefined, b: string | undefined): string | undefined =>
  a === undefined ? b : b === undefined ? a : b < a ? b : a;

function add(a: number, b: number): number {
  const n = a + b;
  if (!Number.isSafeInteger(n)) throw new RangeError('sales total out of range');
  return n;
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Aggregates ticket lines or day lines per day, then per product (or unmatched article), unit and
 * VAT rate. Refunds are negative lines and net out. `match` is called once per article.
 */
export function aggregateSalesRows(
  rows: readonly SalesRow[],
  match: (row: SalesRow) => SalesMatch | null,
): SalesAggregation {
  const rejected: SalesRejectedLine[] = [];
  const accepted: { row: SalesRow; key: string }[] = [];
  const matches = new Map<string, SalesMatch | null>();
  const fractional = new Set<string>();
  for (const row of rows) {
    if (!isAcceptedSalesRow(row)) {
      rejected.push({
        file: row.file,
        line: row.line,
        issues: row.issues,
        totalTtcMicros: row.totalTtcMicros ?? null,
      });
      continue;
    }
    const key = salesArticleKey(row);
    if (!matches.has(key)) matches.set(key, match(row));
    if (row.quantity % 1000 !== 0) fractional.add(key);
    accepted.push({ row, key });
  }

  type Group = SalesHistoryRow;
  interface Day {
    groups: Map<string, Group>;
    tickets: Set<string>;
    declared: number | null;
    total: number;
    lines: number;
  }
  const days = new Map<string, Day>();
  const unmatched = new Map<string, SalesUnmatchedArticle>();
  for (const { row, key } of accepted) {
    const found = matches.get(key) ?? null;
    const quantity = row.quantity!;
    const total = row.totalTtcMicros!;
    const unit: SaleUnit =
      row.saleUnit ?? found?.saleUnit ?? (fractional.has(key) ? 'kg' : 'piece');
    const label = (
      row.name ??
      found?.name ??
      row.externalId ??
      row.gtin ??
      row.itemCode ??
      ''
    ).slice(0, MAX_LABEL_LENGTH);
    let day = days.get(row.day!);
    if (!day)
      days.set(
        row.day!,
        (day = { groups: new Map(), tickets: new Set(), declared: null, total: 0, lines: 0 }),
      );
    day.lines++;
    day.total = add(day.total, total);
    if (row.ticketId !== undefined) day.tickets.add(row.ticketId);
    if (row.ticketCount !== undefined) day.declared = Math.max(day.declared ?? 0, row.ticketCount);
    const groupKey = `${found ? `p${found.productId}` : `a${key}`}|${unit}|${row.vatBps ?? ''}`;
    const g = day.groups.get(groupKey);
    if (g) {
      g.quantity = add(g.quantity, quantity);
      g.totalTtcMicros = add(g.totalTtcMicros, total);
      g.label = smallest(g.label, label)!;
      const ext = smallest(g.externalId, row.externalId);
      if (ext !== undefined) g.externalId = ext;
    } else
      day.groups.set(groupKey, {
        productId: found?.productId ?? null,
        ...(row.externalId !== undefined ? { externalId: row.externalId } : {}),
        label,
        quantity,
        unit,
        totalTtcMicros: total,
        ...(row.vatBps !== undefined ? { vatBps: row.vatBps } : {}),
      });
    if (!found) {
      const k = `${key}|${unit}`;
      const u = unmatched.get(k);
      if (u) {
        u.quantity = add(u.quantity, quantity);
        u.totalTtcMicros = add(u.totalTtcMicros, total);
        u.label = smallest(u.label, label)!;
        u.lines++;
      } else
        unmatched.set(k, {
          label,
          ...(row.externalId !== undefined ? { externalId: row.externalId } : {}),
          ...(row.gtin !== undefined ? { gtin: row.gtin } : {}),
          ...(row.itemCode !== undefined ? { itemCode: row.itemCode } : {}),
          unit,
          quantity,
          totalTtcMicros: total,
          lines: 1,
        });
    }
  }

  const order = (r: SalesHistoryRow) =>
    `${r.productId ?? '~'}\u0000${r.externalId ?? ''}\u0000${r.label}\u0000${r.unit}\u0000${r.vatBps ?? ''}`;
  return {
    days: [...days]
      .sort((a, b) => compare(a[0], b[0]))
      .map(([day, d]) => ({
        day,
        ticketCount: d.tickets.size > 0 ? d.tickets.size : d.declared,
        rows: [...d.groups.values()]
          .map((r) => [order(r), r] as const)
          .sort((a, b) => compare(a[0], b[0]))
          .map(([, r]) => r),
        totalTtcMicros: d.total,
        lines: d.lines,
      })),
    rejected,
    unmatched: [...unmatched.values()].sort(
      (a, b) => b.totalTtcMicros - a.totalTtcMicros || compare(a.label, b.label),
    ),
  };
}
