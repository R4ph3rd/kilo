// Several files of one sales import (K-PLT-171). Pure rule: a day that comes from two chosen files
// is never added up unless the person says so.
import { isAcceptedSalesRow, salesArticleKey, type SalesRow } from './sales.js';
import { normalizeText } from './values.js';

/** What one file says about a day. */
export interface SalesDayFile {
  /** Index in `SalesFilesCheck.files`. */
  file: number;
  /** Accepted lines of this file for that day, and their sum. */
  lines: number;
  totalTtcMicros: number;
}

export interface SalesFileConflict {
  day: string;
  /** `identical`: every file has the same lines for that day. `overlap`: they differ. */
  kind: 'identical' | 'overlap';
  files: SalesDayFile[];
  /** Articles that at least two of the files sold that day. */
  sharedArticles: number;
  /** Files counted. Without a choice: the first one if `identical`, none if `overlap`. */
  counted: number[];
}

export interface SalesFilesCheck {
  /** Names of the files, in the order of the rows. */
  files: string[];
  /** Files whose whole content repeats an earlier one. */
  repeatedFiles: { file: number; sameAs: number }[];
  /** Days present in two files or more, ascending. */
  conflicts: SalesFileConflict[];
  /**
   * The rows to aggregate. A held day keeps the rows of one file (the fullest) so that it can be
   * shown; it must not be written.
   */
  rows: SalesRow[];
  /** Days that must not be written: no file is counted. */
  heldDays: string[];
}

/** A file starts where `buildSalesRows` says so, or where the name changes. */
function splitFiles(rows: readonly SalesRow[]): SalesRow[][] {
  const files: SalesRow[][] = [];
  for (const row of rows) {
    const current = files[files.length - 1];
    if (!current || row.fileStart || current[0]!.file !== row.file) files.push([row]);
    else current.push(row);
  }
  return files;
}

/** Everything a row says, whatever its file and line. */
const contentKey = (r: SalesRow): string =>
  JSON.stringify([
    r.day,
    r.ticketId,
    r.ticketCount,
    r.externalId,
    r.gtin,
    r.itemCode,
    r.name === undefined ? undefined : normalizeText(r.name),
    r.quantity,
    r.saleUnit,
    r.totalTtcMicros,
    r.vatBps,
    isAcceptedSalesRow(r) ? undefined : r.issues.map((i) => [i.column, i.code]),
  ]);

/** Same lines the same number of times, in any order. */
const fingerprint = (rows: readonly SalesRow[]): string =>
  JSON.stringify(rows.map(contentKey).sort());

/**
 * Compares the files of one import day by day. `dayFiles` is the choice of the person: for a day,
 * the indexes of the files to count (all of them to add up, one to keep it, none to leave the day
 * out). Days with a single file ignore it. Throws `RangeError` on an index that is not one of the
 * files of the day.
 */
export function checkSalesFiles(
  input: readonly SalesRow[],
  dayFiles: Readonly<Record<string, readonly number[]>> = {},
): SalesFilesCheck {
  const files = splitFiles(input);
  // Nothing to compare: the common case does not pay for the fingerprints.
  if (files.length < 2)
    return {
      files: files.map((rows) => rows[0]!.file),
      repeatedFiles: [],
      conflicts: [],
      rows: [...input],
      heldDays: [],
    };
  const whole = new Map<string, number>();
  const repeatedFiles: SalesFilesCheck['repeatedFiles'] = [];
  const byDay = new Map<string, Map<number, SalesRow[]>>();
  files.forEach((rows, file) => {
    const print = fingerprint(rows);
    const first = whole.get(print);
    if (first === undefined) whole.set(print, file);
    else repeatedFiles.push({ file, sameAs: first });
    for (const row of rows) {
      if (!isAcceptedSalesRow(row)) continue;
      let day = byDay.get(row.day!);
      if (!day) byDay.set(row.day!, (day = new Map()));
      const of = day.get(file);
      if (of) of.push(row);
      else day.set(file, [row]);
    }
  });

  const conflicts: SalesFileConflict[] = [];
  const heldDays: string[] = [];
  const left = new Set<SalesRow>();
  for (const [day, perFile] of [...byDay].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (perFile.size < 2) continue;
    const present = [...perFile.keys()];
    const prints = new Map(present.map((f) => [f, fingerprint(perFile.get(f)!)]));
    const kind = new Set(prints.values()).size === 1 ? 'identical' : 'overlap';
    const chosen = Object.hasOwn(dayFiles, day) ? dayFiles[day] : undefined;
    if (chosen !== undefined && !(Array.isArray(chosen) && chosen.every((f) => perFile.has(f))))
      throw new RangeError(`choice for ${day} must list files among ${present.join(', ')}`);
    const counted =
      chosen !== undefined
        ? present.filter((f) => chosen.includes(f))
        : kind === 'identical'
          ? [present[0]!]
          : [];

    const stats: SalesDayFile[] = present.map((file) => ({
      file,
      lines: perFile.get(file)!.length,
      totalTtcMicros: perFile.get(file)!.reduce((n, r) => n + r.totalTtcMicros!, 0),
    }));
    const sellers = new Map<string, number>();
    for (const rows of perFile.values())
      for (const key of new Set(rows.map(salesArticleKey)))
        sellers.set(key, (sellers.get(key) ?? 0) + 1);

    let shown = counted;
    if (counted.length === 0) {
      heldDays.push(day);
      // The same version whatever the order of choice: most lines, highest total, then content.
      const fullest = [...stats].sort(
        (a, b) =>
          b.lines - a.lines ||
          b.totalTtcMicros - a.totalTtcMicros ||
          (prints.get(a.file)! < prints.get(b.file)! ? -1 : 1),
      )[0]!;
      shown = [fullest.file];
    }
    for (const file of present)
      if (!shown.includes(file)) for (const row of perFile.get(file)!) left.add(row);
    conflicts.push({
      day,
      kind,
      files: stats,
      sharedArticles: [...sellers.values()].filter((n) => n > 1).length,
      counted,
    });
  }

  // The rejected lines of a repeated file were already reported with the first one.
  for (const { file } of repeatedFiles)
    for (const row of files[file]!) if (!isAcceptedSalesRow(row)) left.add(row);

  return {
    files: files.map((rows) => rows[0]!.file),
    repeatedFiles,
    conflicts,
    rows: input.filter((r) => !left.has(r)),
    heldDays,
  };
}
