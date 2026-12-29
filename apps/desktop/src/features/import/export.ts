import { downloadText } from '../../lib/download';

/** A cell a spreadsheet would run as a formula is kept as text; signed numbers stay numbers. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) && !/^-?\d+(,\d+)?$/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** French spreadsheet CSV: `;` separator, UTF-8 with its mark. */
export const toCsv = (rows: string[][]): string =>
  '\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';

export const downloadCsv = (filename: string, rows: string[][]): void =>
  downloadText(filename, toCsv(rows));
