// Import contract (K-PLT-151): what the wizard builds from CSV files and hands to the database.
// Pure types. The mapping of columns is chosen by the user; no vendor layout is assumed.
import type { Micros } from '../money.js';
import type { Bps } from '../quantity.js';
import type { DlcKind, ProductKind, SaleUnit } from '../types/entities.js';

export type CsvSeparator = ';' | ',' | '\t';

export type ImportIssueCode =
  | 'unsupported_encoding'
  | 'unterminated_quote'
  | 'swallowed_rows'
  | 'extra_cells'
  | 'file_too_large'
  | 'scientific_notation'
  | 'invalid_gtin'
  | 'invalid_item_code'
  | 'invalid_number'
  | 'too_many_decimals'
  | 'negative_value'
  | 'price_not_cents'
  | 'invalid_vat'
  | 'invalid_date'
  | 'ambiguous_date'
  | 'invalid_siret'
  | 'unknown_value'
  | 'unsupported_unit'
  | 'missing_value';

export interface ImportIssue {
  file: string;
  /** Physical line in the file, 1 is the header. 0 for a file-level issue. */
  line: number;
  /** Header of the column, null when the issue is not about one column. */
  column: string | null;
  code: ImportIssueCode;
  /** `error`: the row is rejected. `warning`: the value is ignored, the row is kept. */
  severity: 'error' | 'warning';
  /** `swallowed_rows` and `unterminated_quote`: file lines that a quoted field took in. */
  hiddenRows?: number;
}

export interface CsvRow {
  /** Physical line where the row starts. */
  line: number;
  /** Always text, never converted: leading zeros are kept. */
  cells: string[];
}

export interface ParsedCsv {
  encoding: 'utf-8' | 'windows-1252';
  separator: CsvSeparator;
  headers: string[];
  rows: CsvRow[];
  issues: Omit<ImportIssue, 'file'>[];
}

export type ImportTarget = 'suppliers' | 'products' | 'references' | 'stock';

export type ImportField =
  | 'externalId'
  | 'name'
  | 'siret'
  | 'leadTimeDays'
  | 'category'
  | 'kind'
  | 'unit'
  | 'vatRate'
  | 'allergens'
  | 'origin'
  | 'dlcKind'
  | 'itemCode'
  | 'gtin'
  | 'sellingPriceTtc'
  | 'productExternalId'
  | 'supplierExternalId'
  | 'supplierName'
  | 'supplierCode'
  | 'purchasePriceHt'
  | 'packSizeKg'
  | 'packSizeUnits'
  | 'quantity'
  | 'lotNumber'
  | 'expiry';

/** Field to column index (0-based, the index survives duplicate header names). */
export type ColumnMapping = Partial<Record<ImportField, number>>;

export interface MappingSuggestion {
  mapping: ColumnMapping;
  /** Columns that look like customer data: never proposed (invariant 10). */
  customerDataColumns: number[];
}

interface RowBase {
  file: string;
  line: number;
  issues: ImportIssue[];
}

// Every value is optional: absent means « not mapped or empty », and an update leaves it alone.
export interface SupplierRow extends RowBase {
  externalId?: string;
  name?: string;
  siret?: string;
  leadTimeDays?: number;
}

export interface SupplierLink {
  supplierExternalId?: string;
  supplierName?: string;
  supplierCode?: string;
  purchasePriceHtMicros?: Micros;
  packSizeGrams?: number;
  /** Milli-units. */
  packSizeUnits?: number;
}

export interface ProductRow extends RowBase, SupplierLink {
  externalId?: string;
  name?: string;
  category?: string;
  kind?: ProductKind;
  saleUnit?: SaleUnit;
  vatBps?: Bps;
  /** Absent: « non renseigné ». Empty list: the file says there is none. */
  allergens?: string[];
  origin?: string;
  dlcKind?: DlcKind;
  itemCode?: string;
  gtin?: string;
  sellingPriceTtcMicros?: Micros;
}

export interface ReferenceRow extends RowBase, SupplierLink {
  externalId?: string;
  productExternalId?: string;
  gtin?: string;
  itemCode?: string;
}

export interface StockRow extends RowBase {
  /** External id of the product. */
  externalId?: string;
  gtin?: string;
  itemCode?: string;
  name?: string;
  saleUnit?: SaleUnit;
  /** Grams for kg products, milli-units for pieces (both are the file value times 1000). */
  quantity?: number;
  lotNumber?: string;
  /** YYYY-MM-DD. */
  expiry?: string;
  /** The date cell as written, only when it was not read (invalid or ambiguous). */
  expiryText?: string;
  expiryKind?: DlcKind;
}

export interface ImportInput {
  /** Name of the origin system, e.g. `geskopro`. Half of every `externalRef`. */
  source: string;
  suppliers?: SupplierRow[];
  products?: ProductRow[];
  references?: ReferenceRow[];
  stock?: StockRow[];
}
