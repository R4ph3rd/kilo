// Reading and row building of the chosen files. Runs in a worker (parser.ts) so that large files
// never freeze the screen. Cells are kept in memory only, never stored nor sent anywhere.
import {
  buildProductRows,
  buildReferenceRows,
  buildSalesRows,
  buildStockRows,
  buildSupplierRows,
  parseCsv,
  suggestMapping,
  suggestSalesMapping,
  type ParsedCsv,
} from '@kilo/core';

export type Target = 'suppliers' | 'products' | 'references' | 'stock' | 'sales';
/** Field name to column index. */
export type Mapping = Record<string, number>;

export type FileError = 'spreadsheet' | 'file_too_large' | 'unsupported_encoding' | 'empty';

export interface FileSummary {
  id: string;
  name: string;
  headers: string[];
  rowCount: number;
  /** A few values of each column. */
  samples: string[][];
  /** Columns that are never proposed nor offered: customer, cashier and payment data. */
  hiddenColumns: number[];
  suggested: Mapping;
  error: FileError | null;
}

export type ParseRequest =
  | { op: 'read'; id: string; name: string; target: Target; bytes: Uint8Array }
  | { op: 'build'; id: string; name: string; target: Target; mapping: Mapping }
  | { op: 'drop'; id: string };

const SAMPLES = 3;

export function createParseCore() {
  const files = new Map<string, ParsedCsv>();
  return (request: ParseRequest): unknown => {
    if (request.op === 'drop') return void files.delete(request.id);
    if (request.op === 'build') {
      const csv = files.get(request.id);
      if (!csv) throw new Error('unknown file');
      const { mapping, name } = request;
      switch (request.target) {
        case 'suppliers':
          return buildSupplierRows(csv, mapping, name);
        case 'products':
          return buildProductRows(csv, mapping, name);
        case 'references':
          return buildReferenceRows(csv, mapping, name);
        case 'stock':
          return buildStockRows(csv, mapping, name);
        case 'sales':
          return buildSalesRows(csv, mapping, name);
      }
    }
    const csv = parseCsv(request.bytes);
    files.set(request.id, csv);
    const fatal = csv.issues.find((i) => i.line === 0)?.code;
    const error: FileError | null =
      fatal === 'file_too_large' || fatal === 'unsupported_encoding'
        ? fatal
        : csv.rows.length === 0
          ? 'empty'
          : null;
    let suggested: Mapping;
    let hiddenColumns: number[];
    if (request.target === 'sales') {
      const s = suggestSalesMapping(csv.headers);
      suggested = s.mapping;
      hiddenColumns = [...s.customerDataColumns, ...s.excludedColumns];
    } else {
      const s = suggestMapping(csv.headers, request.target);
      suggested = s.mapping;
      hiddenColumns = s.customerDataColumns;
    }
    const samples = csv.headers.map((_, column) => {
      const found: string[] = [];
      if (hiddenColumns.includes(column)) return found;
      for (const row of csv.rows) {
        const cell = (row.cells[column] ?? '').trim();
        if (cell !== '') found.push(cell.slice(0, 40));
        if (found.length === SAMPLES) break;
      }
      return found;
    });
    const summary: FileSummary = {
      id: request.id,
      name: request.name,
      headers: csv.headers,
      rowCount: csv.rows.length,
      samples,
      hiddenColumns,
      suggested,
      error,
    };
    return summary;
  };
}
