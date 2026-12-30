// CSV reader without dependency. Every cell stays text.
import type { CsvRow, CsvSeparator, ParsedCsv } from './types.js';

export const MAX_CSV_BYTES = 30 * 1024 * 1024;

/** Windows-1252 code points for bytes 0x80 to 0x9F; the rest equals Latin-1. */
const CP1252: Record<number, number> = {
  0x80: 0x20ac,
  0x82: 0x201a,
  0x83: 0x0192,
  0x84: 0x201e,
  0x85: 0x2026,
  0x86: 0x2020,
  0x87: 0x2021,
  0x88: 0x02c6,
  0x89: 0x2030,
  0x8a: 0x0160,
  0x8b: 0x2039,
  0x8c: 0x0152,
  0x8e: 0x017d,
  0x91: 0x2018,
  0x92: 0x2019,
  0x93: 0x201c,
  0x94: 0x201d,
  0x95: 0x2022,
  0x96: 0x2013,
  0x97: 0x2014,
  0x98: 0x02dc,
  0x99: 0x2122,
  0x9a: 0x0161,
  0x9b: 0x203a,
  0x9c: 0x0153,
  0x9e: 0x017e,
  0x9f: 0x0178,
};

function decode(bytes: Uint8Array): { text: string; encoding: ParsedCsv['encoding'] } {
  try {
    // TextDecoder strips a UTF-8 BOM itself.
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' };
  } catch {
    let text = '';
    for (let i = 0; i < bytes.length; i += 8192)
      text += String.fromCharCode(
        ...Array.from(bytes.subarray(i, i + 8192), (b) => CP1252[b] ?? b),
      );
    return { text, encoding: 'windows-1252' };
  }
}

/** The separator that appears most outside quotes in the header line; `;` on a tie. */
function detectSeparator(text: string): CsvSeparator {
  const counts: Record<CsvSeparator, number> = { ';': 0, ',': 0, '\t': 0 };
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === '\n' || ch === '\r')) break;
    else if (!quoted && (ch === ';' || ch === ',' || ch === '\t')) counts[ch]++;
  }
  let best: CsvSeparator = ';';
  for (const s of ['\t', ','] as const) if (counts[s] > counts[best]) best = s;
  return best;
}

/**
 * File lines that the quoted cells of a record took in, after their first line. Blank lines do not
 * count, except the one where the quote closes.
 */
const linesTakenIn = (cells: string[]): number =>
  cells.reduce((n, c) => {
    const after = c.split(/\r\n|\r|\n/).slice(1);
    return n + after.filter((l, i) => i === after.length - 1 || l.trim() !== '').length;
  }, 0);

/**
 * A quoted field on several lines is legitimate. It hides rows when it also holds separators: a
 * whole row of them, or enough to leave the record with a wrong number of columns.
 */
function swallowedRows(
  cells: string[],
  headers: string[],
  separator: CsvSeparator,
): { column: string; hiddenRows: number } | null {
  const long = cells.flatMap((c, i) => (/[\r\n]/.test(c) ? [i] : []));
  const held = long.reduce((n, i) => n + cells[i]!.split(separator).length - 1, 0);
  if (held === 0 || (held < headers.length - 1 && cells.length === headers.length)) return null;
  const hiddenRows = linesTakenIn(long.map((i) => cells[i]!));
  return hiddenRows > 0 ? { column: (headers[long[0]!] ?? '').trim(), hiddenRows } : null;
}

export function parseCsv(bytes: Uint8Array): ParsedCsv {
  const empty = (code: 'unsupported_encoding' | 'file_too_large'): ParsedCsv => ({
    encoding: 'utf-8',
    separator: ';',
    headers: [],
    rows: [],
    issues: [{ line: 0, column: null, code, severity: 'error' }],
  });
  if (bytes.length > MAX_CSV_BYTES) return empty('file_too_large');
  // UTF-16 (« texte Unicode » of spreadsheets) would decode as noise.
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff))
    return empty('unsupported_encoding');

  const { text, encoding } = decode(bytes);
  const separator = detectSeparator(text);
  const issues: ParsedCsv['issues'] = [];
  const records: CsvRow[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  const endCell = () => {
    cells.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    // The first record is the header; an unterminated quote has its own issue.
    const header = records[0];
    const hidden = header && !quoted ? swallowedRows(cells, header.cells, separator) : null;
    if (hidden)
      issues.push({ line: start, code: 'swallowed_rows', severity: 'warning', ...hidden });
    if (cells.some((c) => c.trim() !== '')) records.push({ line: start, cells });
    cells = [];
    start = line + 1;
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const newline = ch === '\n' || (ch === '\r' && text[i + 1] !== '\n');
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else {
        cell += ch;
        if (newline) line++;
      }
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === separator) endCell();
    else if (newline) {
      endRow();
      line++;
    } else if (ch !== '\r') cell += ch;
  }
  if (quoted) {
    const hiddenRows = linesTakenIn([cell.replace(/[\r\n]+$/, '')]);
    issues.push({
      line: start,
      column: null,
      code: 'unterminated_quote',
      severity: 'error',
      ...(hiddenRows > 0 ? { hiddenRows } : {}),
    });
  }
  if (cell !== '' || cells.length > 0) endRow();

  const header = records.shift();
  return {
    encoding,
    separator,
    headers: header ? header.cells.map((h) => h.trim()) : [],
    rows: records,
    issues,
  };
}
