// Sales history import (K-PLT-156). FISCAL: appends `sales_history.imported` events only. No
// ticket, number, signature, closure, grand total, stock movement or lot is read or written.
import {
  aggregateSalesRows,
  checkSalesFiles,
  codeIdentity,
  isCalendarDate,
  MAX_SALES_ROWS_PER_DAY,
  normalizeText,
  type EventDraft,
  type EventPayloads,
  type SalesAggregation,
  type SalesDayAggregate,
  type SalesFilesCheck,
  type SalesImportInput,
  type SalesMatch,
  type SalesRow,
} from '@kilo/core';
import { can } from '../users/roles.js';
import { parisDay } from './dates.js';
import { KiloError } from './errors.js';
import { CatalogueView } from './import-plan.js';
import type { PosDeps } from './pos-commands.js';
import { isSuperseded, salesDayDigest } from './sales-history.js';
import { salesHistoryKey, type ImportedSalesDay, type KiloState } from './state.js';

export interface SalesImportOptions {
  /** Days with Kilo sales that the user chose to import anyway. */
  includeKiloDays?: string[];
  /**
   * Days present in several chosen files: indexes (`plan.files`) of the files to count. All of them
   * adds up, one keeps it, none leaves the day out. Without a choice, identical days count once and
   * differing days are not written.
   */
  dayFiles?: Record<string, number[]>;
  /** Days already stored under another source that are to be added to it all the same. */
  addToOtherSourceDays?: string[];
}

/**
 * `new` and `changed` are written (`changed` replaces the stored day). `unchanged`: identical
 * content already there. `excluded_kilo`: Kilo has sales that day. `file_overlap`: the chosen files
 * differ on that day. `other_source`: stored under another source, writing would add up. These two
 * wait for a choice. `future_day` and `too_many_rows` are refused.
 */
export type SalesDayStatus =
  | 'new'
  | 'changed'
  | 'unchanged'
  | 'excluded_kilo'
  | 'file_overlap'
  | 'other_source'
  | 'future_day'
  | 'too_many_rows';

export interface SalesDayReport {
  day: string;
  status: SalesDayStatus;
  totalTtcMicros: number;
  ticketCount: number | null;
  /** Aggregated rows and file lines. */
  rows: number;
  lines: number;
  hasKiloSales: boolean;
}

/** A day of the files that the history already holds. */
export interface SalesStoredConflict {
  day: string;
  source: string;
  /** Same source: writing replaces the stored day. Another source: it would add to it. */
  sameSource: boolean;
  /** Same articles, quantities and amounts, or not. */
  kind: 'identical' | 'overlap';
  storedTotalTtcMicros: number;
}

export interface SalesMonthReport {
  month: string;
  /**
   * Every accepted line of the files, a day present in several counted as `dayFiles` says (one
   * version while it waits for a choice): what to compare with the former reports.
   */
  fileTotalTtcMicros: number;
  /** Days that are or will be in the history (new, changed, unchanged). */
  keptTotalTtcMicros: number;
  days: number;
}

export interface SalesImportPlan {
  input: SalesImportInput;
  options: SalesImportOptions;
  /** Catalogue revision the products were matched on. */
  revision: number;
  period: { from: string; to: string } | null;
  totalTtcMicros: number;
  days: SalesDayReport[];
  /** Names of the chosen files, in order: `dayFiles` refers to these indexes. */
  files: string[];
  /** Files whose whole content repeats an earlier one. */
  repeatedFiles: SalesFilesCheck['repeatedFiles'];
  /** Days present in several chosen files, identical or differing. */
  fileConflicts: SalesFilesCheck['conflicts'];
  storedConflicts: SalesStoredConflict[];
  /** Lines where a quoted field took in `rows` lines of the file, which are not read. */
  swallowedRows: { file: string; line: number; rows: number }[];
  months: SalesMonthReport[];
  unmatched: SalesAggregation['unmatched'];
  rejected: SalesAggregation['rejected'];
  /** Sum of the rejected lines whose amount could be read. */
  rejectedTotalTtcMicros: number;
  /** Days of the files on which Kilo has sales. */
  kiloDays: string[];
  counts: Record<SalesDayStatus, number>;
}

export interface ApplySalesImportOptions {
  /** Called after each batch of days. */
  onProgress?: (p: { done: number; total: number }) => void;
  /** Days per append. Default 20. */
  batchSize?: number;
}

export interface ApplySalesImportResult {
  importId: string;
  /** Events written, one per day. */
  written: number;
  unchanged: number;
  /** Days not written: Kilo sales, future or too large. */
  excluded: number;
}

/** External reference, then GTIN, then item code, as the catalogue import does. */
function matcher(view: CatalogueView, source: string) {
  return (row: SalesRow): SalesMatch | null => {
    const name = row.name === undefined ? undefined : normalizeText(row.name);
    let ids = row.externalId
      ? [row.externalId]
      : [
          ...(row.gtin ? [`gtin:${codeIdentity(row.gtin)}`] : []),
          ...(row.itemCode ? [`item:${row.itemCode}`] : []),
        ];
    if (ids.length === 0 && name) ids = [`name:${name}`];
    let id: string | undefined;
    for (const ext of ids) id ??= view.external('product', source, ext);
    if (id === undefined && row.gtin) {
      const holders = view.codeHolders(row.gtin);
      if (holders.length === 1) id = holders[0];
    }
    if (id === undefined && row.itemCode) id = view.itemCodeOwner(row.itemCode);
    const p = id === undefined ? undefined : view.product(id);
    return p ? { productId: p.id, name: p.name, saleUnit: p.saleUnit } : null;
  };
}

const content = (d: SalesDayAggregate, kilo: boolean) => ({
  ...(d.ticketCount === null ? {} : { ticketCount: d.ticketCount }),
  rows: d.rows,
  ...(kilo ? { withKiloSales: true as const } : {}),
});

/** Articles, quantities and amounts of a day, whatever their order. */
const soldOf = (rows: ImportedSalesDay['rows']): string =>
  JSON.stringify(
    rows
      .map(([id, unit, quantity, total, label]) =>
        JSON.stringify([id ?? `~${label}`, unit, quantity, total]),
      )
      .sort(),
  );

function compareStored(
  s: KiloState,
  source: string,
  d: SalesDayAggregate,
  stored: readonly ImportedSalesDay[],
): SalesStoredConflict[] {
  const sold = soldOf(
    d.rows.map((r) => [r.productId, r.unit, r.quantity, r.totalTtcMicros, r.label]),
  );
  const digest = salesDayDigest(content(d, s.kiloSaleDays.has(d.day)));
  return stored.map((c) => ({
    day: d.day,
    source: c.source,
    sameSource: c.source === source,
    kind: (c.source === source ? c.digest === digest : soldOf(c.rows) === sold)
      ? 'identical'
      : 'overlap',
    storedTotalTtcMicros: c.rows.reduce((n, r) => n + r[3], 0),
  }));
}

/** Stored days by date, all sources. Superseded ones add nothing and are left out. */
function storedByDay(s: KiloState): Map<string, ImportedSalesDay[]> {
  const out = new Map<string, ImportedSalesDay[]>();
  for (const d of s.salesHistory.values()) {
    if (isSuperseded(s, d)) continue;
    const of = out.get(d.day);
    if (of) of.push(d);
    else out.set(d.day, [d]);
  }
  for (const of of out.values()) of.sort((a, b) => (a.source < b.source ? -1 : 1));
  return out;
}

/** The choices of the person, and the days the files leave undecided. */
interface Choices {
  kilo: Set<string>;
  held: Set<string>;
  otherSource: Set<string>;
}

const choicesOf = (options: SalesImportOptions, files: SalesFilesCheck): Choices => ({
  kilo: new Set(options.includeKiloDays ?? []),
  held: new Set(files.heldDays),
  otherSource: new Set(options.addToOtherSourceDays ?? []),
});

interface Computed {
  files: SalesFilesCheck;
  stored: Map<string, ImportedSalesDay[]>;
  aggregation: SalesAggregation;
  days: { report: SalesDayReport; aggregate: SalesDayAggregate }[];
}

export function createSalesCommands(deps: PosDeps) {
  const { command, emit, makeId, actor, clock } = deps;

  function need(s: KiloState): void {
    const role = deps.role(s);
    if (!role || !can(role, 'settings'))
      throw new KiloError('forbidden', `${role ?? 'unknown role'} cannot import`);
  }

  function statusOf(
    s: KiloState,
    source: string,
    d: SalesDayAggregate,
    choices: Choices,
    stored: Map<string, ImportedSalesDay[]>,
    today: string,
  ): SalesDayStatus {
    if (d.day > today) return 'future_day';
    const kilo = s.kiloSaleDays.has(d.day);
    if (kilo && !choices.kilo.has(d.day)) return 'excluded_kilo';
    if (choices.held.has(d.day)) return 'file_overlap';
    if (d.rows.length > MAX_SALES_ROWS_PER_DAY) return 'too_many_rows';
    const cur = s.salesHistory.get(salesHistoryKey(source, d.day));
    if (!cur) return stored.has(d.day) && !choices.otherSource.has(d.day) ? 'other_source' : 'new';
    return cur.digest === salesDayDigest(content(d, kilo)) ? 'unchanged' : 'changed';
  }

  function compute(s: KiloState, input: SalesImportInput, options: SalesImportOptions): Computed {
    need(s);
    if (typeof input.source !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(input.source))
      throw new KiloError('invalid_input', 'source must match [A-Za-z0-9_-]{1,40}');
    if (!Array.isArray(input.sales))
      throw new KiloError('invalid_input', 'sales rows are required');
    // The file reader never gives an impossible day; a caller that builds the rows might.
    for (const row of input.sales)
      if (row.day !== undefined && !isCalendarDate(row.day))
        throw new KiloError('invalid_input', `${row.file}:${row.line}: no such day ${row.day}`);
    let files: SalesFilesCheck;
    try {
      files = checkSalesFiles(input.sales, options.dayFiles);
    } catch (e) {
      if (e instanceof RangeError) throw new KiloError('invalid_input', e.message);
      throw e;
    }
    const aggregation = aggregateSalesRows(files.rows, matcher(new CatalogueView(s), input.source));
    const choices = choicesOf(options, files);
    const stored = storedByDay(s);
    const today = parisDay(clock());
    const days = aggregation.days.map((aggregate) => ({
      aggregate,
      report: {
        day: aggregate.day,
        status: statusOf(s, input.source, aggregate, choices, stored, today),
        totalTtcMicros: aggregate.totalTtcMicros,
        ticketCount: aggregate.ticketCount,
        rows: aggregate.rows.length,
        lines: aggregate.lines,
        hasKiloSales: s.kiloSaleDays.has(aggregate.day),
      },
    }));
    return { files, stored, aggregation, days };
  }

  const written = (status: SalesDayStatus) => status === 'new' || status === 'changed';

  return {
    /** Dry run: what `applySalesImport` would write. Writes nothing. Manager only. */
    planSalesImport(
      input: SalesImportInput,
      options: SalesImportOptions = {},
    ): Promise<SalesImportPlan> {
      return command(async (s) => {
        const { files, stored, aggregation, days } = compute(s, input, options);
        const reports = days.map((d) => d.report);
        const months = new Map<string, SalesMonthReport>();
        const counts: SalesImportPlan['counts'] = {
          new: 0,
          changed: 0,
          unchanged: 0,
          excluded_kilo: 0,
          file_overlap: 0,
          other_source: 0,
          future_day: 0,
          too_many_rows: 0,
        };
        let total = 0;
        for (const r of reports) {
          counts[r.status]++;
          total += r.totalTtcMicros;
          const month = r.day.slice(0, 7);
          let m = months.get(month);
          if (!m)
            months.set(
              month,
              (m = { month, fileTotalTtcMicros: 0, keptTotalTtcMicros: 0, days: 0 }),
            );
          m.days++;
          m.fileTotalTtcMicros += r.totalTtcMicros;
          if (written(r.status) || r.status === 'unchanged')
            m.keptTotalTtcMicros += r.totalTtcMicros;
        }
        return {
          input,
          options,
          revision: s.catalogRevision,
          period: reports.length
            ? { from: reports[0]!.day, to: reports[reports.length - 1]!.day }
            : null,
          totalTtcMicros: total,
          days: reports,
          files: files.files,
          repeatedFiles: files.repeatedFiles,
          fileConflicts: files.conflicts,
          storedConflicts: days.flatMap(({ aggregate }) =>
            compareStored(s, input.source, aggregate, stored.get(aggregate.day) ?? []),
          ),
          swallowedRows: input.sales.flatMap((r) =>
            r.issues.flatMap((i) =>
              i.code === 'swallowed_rows'
                ? [{ file: r.file, line: r.line, rows: i.hiddenRows ?? 0 }]
                : [],
            ),
          ),
          months: [...months.values()],
          unmatched: aggregation.unmatched,
          rejected: aggregation.rejected,
          rejectedTotalTtcMicros: aggregation.rejected.reduce(
            (n, r) => n + (r.totalTtcMicros ?? 0),
            0,
          ),
          kiloDays: reports.filter((r) => r.hasKiloSales).map((r) => r.day),
          counts,
        };
      });
    },

    /**
     * Writes one `sales_history.imported` per new or changed day. Refused (`stale_plan`) when the
     * catalogue changed since the plan. Each batch is atomic and sales run between batches; after
     * an interruption, apply or plan again: days already written are `unchanged`.
     */
    async applySalesImport(
      plan: SalesImportPlan,
      opts: ApplySalesImportOptions = {},
    ): Promise<ApplySalesImportResult> {
      const size = opts.batchSize ?? 20;
      if (!Number.isSafeInteger(size) || size <= 0)
        throw new KiloError('invalid_input', 'batchSize must be a positive integer');
      const { source } = plan.input;
      const computed = await command(async (s) => {
        need(s);
        if (s.catalogRevision !== plan.revision)
          throw new KiloError('stale_plan', 'the catalogue changed, plan the import again');
        return compute(s, plan.input, plan.options);
      });
      const importId = makeId();
      const todo = computed.days.filter((d) => written(d.report.status));
      const choices = choicesOf(plan.options, computed.files);
      let count = 0;
      let unchanged = computed.days.filter((d) => d.report.status === 'unchanged').length;
      let excluded = computed.days.length - todo.length - unchanged;
      for (let i = 0; i < todo.length; i += size) {
        await command(async (s) => {
          const drafts: EventDraft[] = [];
          const stored = storedByDay(s);
          for (const { aggregate } of todo.slice(i, i + size)) {
            // Checked again: a sale or a sync may have happened between two batches.
            const status = statusOf(s, source, aggregate, choices, stored, parisDay(clock()));
            if (status === 'unchanged') unchanged++;
            else if (!written(status)) excluded++;
            else {
              const payload: EventPayloads['sales_history.imported'] = {
                source,
                importId,
                day: aggregate.day,
                ...content(aggregate, s.kiloSaleDays.has(aggregate.day)),
              };
              drafts.push({ type: 'sales_history.imported', actor, payload });
            }
          }
          if (drafts.length > 0) await emit(drafts);
          count += drafts.length;
        });
        opts.onProgress?.({ done: Math.min(i + size, todo.length), total: todo.length });
        // Let the screen draw and a waiting sale run.
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      return { importId, written: count, unchanged, excluded };
    },
  };
}
