// K-PLT-161: the files of `analytics/fixtures/import/` against `expected.json`, which the
// analytics package computes from its own records. Never edit it to make this test pass.
import {
  buildProductRows,
  buildReferenceRows,
  buildSalesRows,
  buildStockRows,
  buildSupplierRows,
  parseCsv,
  suggestMapping,
  suggestSalesMapping,
  type ImportInput,
  type ImportIssue,
  type ImportTarget,
  type SalesImportInput,
} from '@kilo/core';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ImportOptions, ImportPlan } from './import-plan.js';
import { makePos } from './test-util.js';

const ROOT = new URL('../../../../analytics/fixtures/import/', import.meta.url);
const expected = JSON.parse(readFileSync(new URL('expected.json', ROOT), 'utf8'));
const SOURCE: string = expected.source;
const sets = expected.sets;

interface ExpectedLot {
  line: number;
  externalId: string;
  quantity: number;
  lotNumber: string | null;
  expiry: string | null;
}
interface ResolutionCase {
  resolutions: { entity: string; file: string; line: number; action: 'create' | 'skip' }[];
  plan: unknown;
  openingQuantities: Record<string, number[]>;
}

const CATALOGUE: [string, ImportTarget, keyof Omit<ImportInput, 'source'>][] = [
  ['fournisseurs.csv', 'suppliers', 'suppliers'],
  ['produits.csv', 'products', 'products'],
  ['references.csv', 'references', 'references'],
  ['stock.csv', 'stock', 'stock'],
];
const BUILDERS = {
  suppliers: buildSupplierRows,
  products: buildProductRows,
  references: buildReferenceRows,
  stock: buildStockRows,
};

const read = (path: string) => parseCsv(new Uint8Array(readFileSync(new URL(path, ROOT))));
const names = (headers: string[], mapping: object) =>
  Object.fromEntries(Object.entries(mapping).map(([f, i]) => [f, headers[i as number]]));
const plainIssues = (issues: Omit<ImportIssue, 'file'>[]) =>
  issues
    .map(({ line, column, code, severity }) => ({ line, column, code, severity }))
    .sort((a, b) => a.line - b.line || String(a.column).localeCompare(String(b.column)));

function load(folder: string, file: string, target: ImportTarget) {
  const csv = read(`${folder}/${file}`);
  const { mapping, customerDataColumns } = suggestMapping(csv.headers, target);
  const rows = BUILDERS[target](csv, mapping, file.replace('_zeros_perdus', ''));
  return { csv, mapping, customerDataColumns, rows };
}

function loadSales(folder: string) {
  const csv = read(`${folder}/ventes.csv`);
  const suggestion = suggestSalesMapping(csv.headers);
  const rows = buildSalesRows(csv, suggestion.mapping, 'ventes.csv');
  return { csv, ...suggestion, rows };
}

function catalogue(folder: string): ImportInput {
  const input: ImportInput = { source: SOURCE };
  for (const [file, target, key] of CATALOGUE)
    Object.assign(input, { [key]: load(folder, file, target).rows });
  return input;
}

const salesInput = (folder: string): SalesImportInput => ({
  source: SOURCE,
  sales: loadSales(folder).rows,
});

type Pos = ReturnType<typeof makePos>;
const register = () => makePos({ start: '2026-12-01T09:00:00.000Z' });

async function importCatalogue(p: Pos, input: ImportInput, options: ImportOptions = {}) {
  const plan = await p.kilo.planImport(input, options);
  const result = await p.kilo.applyImport(plan);
  expect(result.complete).toBe(true);
  expect((await p.kilo.state()).invalidEvents).toEqual([]);
  return { plan, result };
}

async function importSales(p: Pos, input: SalesImportInput) {
  const plan = await p.kilo.planSalesImport(input);
  await p.kilo.applySalesImport(plan);
  return plan;
}

async function withClean() {
  const p = register();
  await importCatalogue(p, catalogue('clean'));
  return p;
}

async function externalIds(p: Pos) {
  const state = await p.kilo.state();
  return (productId: string) => state.products.get(productId)!.externalRef!.id;
}

const planLines = (plan: ImportPlan) =>
  plan.items.map(({ file, line, entity, action, reason }) => ({
    file,
    line,
    entity,
    action,
    reason,
  }));

const sorted = (q: Record<string, number[]>) =>
  Object.fromEntries(Object.entries(q).map(([k, v]) => [k, [...v].sort((a, b) => a - b)]));

/** What an import left in stock or aside, per article. */
async function openingOf(p: Pos) {
  const state = await p.kilo.state();
  const ext = await externalIds(p);
  const out: {
    externalId: string;
    quantity: number;
    lotNumber: string | null;
    expiry: string | null;
  }[] = [];
  for (const e of await p.store.all()) {
    if (e.type === 'stock.moved' && e.payload.reason === 'opening') {
      const lot = state.lots.get(e.payload.lotId)!;
      out.push({
        externalId: ext(e.payload.productId),
        quantity: e.payload.quantity,
        lotNumber: lot.internal ? null : lot.lotNumber,
        expiry: lot.expiry,
      });
    } else if (e.type === 'stock.opening_pending') {
      const { productId, quantity, lotNumber, expiry } = e.payload;
      out.push({ externalId: ext(productId), quantity, lotNumber, expiry });
    }
  }
  return out;
}

const quantitiesOf = (lots: { externalId: string; quantity: number }[]) => {
  const out: Record<string, number[]> = {};
  for (const l of lots) (out[l.externalId] ??= []).push(l.quantity);
  return sorted(out);
};

/** Independent of the order of the lots and of their keys. */
const lotOrder = <T extends object>(lots: T[]) =>
  lots.map((l) => JSON.stringify(l, Object.keys(l).sort())).sort();

describe('parsing of the fixture files', () => {
  const cases = Object.entries<{ files: object }>(sets).flatMap(([set, s]) =>
    Object.keys(s.files).map((file) => [set, file] as const),
  );

  it.each(cases)('%s/%s', (set, file) => {
    const want = sets[set].files[file];
    const folder = set === 'dirtySales' || set === 'lostZeros' ? 'dirty' : set;
    const target = CATALOGUE.find(([f]) => f === file)?.[1] ?? 'products';
    const got = file === 'ventes.csv' ? loadSales(folder) : load(folder, file, target);
    const { csv, rows } = got;
    const columns = (list: number[]) => list.map((i) => csv.headers[i]);
    expect.soft(csv.encoding).toBe(want.encoding);
    expect.soft(csv.separator).toBe(want.separator);
    expect.soft(csv.headers).toEqual(want.headers);
    expect.soft(csv.rows.length).toBe(want.dataRows);
    expect.soft(rows.length).toBe(want.builtRows);
    expect.soft(names(csv.headers, got.mapping)).toEqual(want.mapping);
    expect
      .soft(plainIssues(rows.flatMap((r) => r.issues as ImportIssue[])))
      .toEqual(plainIssues(want.issues));
    if ('excludedColumns' in got) {
      expect.soft(columns(got.excludedColumns)).toEqual(want.excludedColumns);
      expect.soft(columns(got.customerDataColumns)).toEqual(want.customerDataColumns);
    }
  });
});

describe('clean set', () => {
  it('plans and applies on an empty catalogue', async () => {
    const p = register();
    const input = catalogue('clean');
    const { plan } = await importCatalogue(p, input);
    expect.soft(plan.counts).toEqual(sets.clean.plan);
    const stock = plan.items.filter((i) => i.entity === 'stock');
    const reasons: Record<string, number> = {};
    for (const i of stock) reasons[i.reason] = (reasons[i.reason] ?? 0) + 1;
    expect.soft(reasons).toEqual(sets.clean.stockReasons);
    const read = Object.fromEntries(
      input.stock!.filter((r) => r.expiry).map((r) => [r.externalId, r.expiry]),
    );
    expect.soft(read).toEqual(sets.clean.expiryRead);
    const lots = await openingOf(p);
    expect.soft(lotOrder(lots)).toEqual(
      lotOrder(
        input.stock!.map((r) => ({
          externalId: r.externalId!,
          quantity: r.quantity!,
          lotNumber: r.lotNumber ?? null,
          expiry: r.expiry ?? null,
        })),
      ),
    );
    const again = await importCatalogue(p, input);
    expect.soft(again.result.events).toBe(0);
  });
});

describe('dirty set', () => {
  const want = sets.dirty;

  async function dirty(options: ImportOptions = {}) {
    const p = register();
    const input = catalogue('dirty');
    const { plan } = await importCatalogue(p, input, options);
    return { p, input, plan };
  }

  it('plans every line as expected', async () => {
    const { plan } = await dirty();
    expect.soft(plan.counts).toEqual(want.plan);
    const got = planLines(plan);
    for (const line of want.planLines)
      expect
        .soft(
          got.filter(
            (g) => g.file === line.file && g.line === line.line && g.entity === line.entity,
          ),
          `${line.file}:${line.line} ${line.entity}`,
        )
        .toEqual([line]);
    expect.soft(got.length).toBe(want.planLines.length);
  });

  it('records the expected opening stock, and nothing new on a second import', async () => {
    const { p, input, plan } = await dirty();
    const created = plan.items
      .filter((i) => i.entity === 'stock' && i.action === 'create')
      .map((i) => {
        const row = input.stock!.find((r) => r.line === i.line)!;
        return {
          line: row.line,
          externalId: row.externalId!,
          quantity: row.quantity!,
          lotNumber: row.lotNumber ?? null,
          expiry: row.expiry ?? null,
        };
      });
    expect.soft(lotOrder(created)).toEqual(lotOrder(want.openingLots));
    const lots = await openingOf(p);
    expect.soft(quantitiesOf(lots)).toEqual(sorted(want.openingQuantities));
    expect.soft(lotOrder(lots)).toEqual(
      lotOrder(
        (want.openingLots as ExpectedLot[]).map(({ externalId, quantity, lotNumber, expiry }) => ({
          externalId,
          quantity,
          lotNumber,
          expiry,
        })),
      ),
    );
    const again = await importCatalogue(p, input);
    expect.soft(again.result.events).toBe(0);
  });

  it.each(want.resolutionCases as ResolutionCase[])(
    'applies the choices of the person',
    async (c) => {
      const resolutions: ImportOptions['resolutions'] = Object.fromEntries(
        c.resolutions.map((r) => [`${r.entity}:${r.file}:${r.line}`, { action: r.action }]),
      );
      const { p, plan } = await dirty({ resolutions });
      expect.soft(plan.counts).toEqual(c.plan);
      expect.soft(quantitiesOf(await openingOf(p))).toEqual(sorted(c.openingQuantities));
    },
  );
});

describe('lost leading zeros', () => {
  it('proposes conflicts, never a second product', async () => {
    const p = await withClean();
    const { rows } = load('dirty', 'produits_zeros_perdus.csv', 'products');
    const plan = await p.kilo.planImport({ source: SOURCE, products: rows as never });
    const ext = await externalIds(p);
    expect.soft(plan.counts).toEqual(sets.lostZeros.plan);
    expect
      .soft(
        plan.items.map(({ line, entity, action, reason, candidates }) => ({
          line,
          entity,
          action,
          reason,
          candidate: ext(candidates![0]!),
        })),
      )
      .toEqual(sets.lostZeros.planLines);
  });
});

/** The sales of one plan and of the history it left, in the shape of `expected.json`. */
async function salesOf(p: Pos, plan: Awaited<ReturnType<typeof importSales>>) {
  const state = await p.kilo.state();
  const ext = await externalIds(p);
  const days: Record<string, unknown> = {};
  for (const d of plan.days) {
    const products: Record<string, { quantity: number; unit: string; totalTtcMicros: number }> = {};
    for (const [productId, unit, quantity, total, label] of state.salesHistory.get(
      `${SOURCE}\u0000${d.day}`,
    )!.rows) {
      const key = productId === null ? `unmatched:${label}` : ext(productId);
      const t = (products[key] ??= { quantity: 0, unit, totalTtcMicros: 0 });
      t.quantity += quantity;
      t.totalTtcMicros += total;
    }
    days[d.day] = {
      lines: d.lines,
      ticketCount: d.ticketCount,
      totalTtcMicros: d.totalTtcMicros,
      products,
    };
  }
  return {
    acceptedLines: plan.days.reduce((n, d) => n + d.lines, 0),
    period: plan.period,
    totalTtcMicros: plan.totalTtcMicros,
    months: Object.fromEntries(plan.months.map((m) => [m.month, m.fileTotalTtcMicros])),
    days,
    unmatched: Object.fromEntries(
      plan.unmatched.map(({ label, unit, quantity, totalTtcMicros, lines }) => [
        label,
        { unit, quantity, totalTtcMicros, lines },
      ]),
    ),
    rejected: plan.rejected.map((r) => ({
      line: r.line,
      codes: r.issues
        .filter((i) => i.severity === 'error')
        .map((i) => i.code)
        .sort(),
      totalTtcMicros: r.totalTtcMicros,
    })),
    rejectedTotalTtcMicros: plan.rejectedTotalTtcMicros,
  };
}

const historyMonths = async (p: Pos) =>
  Object.fromEntries(
    (await p.kilo.queries.importedSalesHistory()).months.map((m) => [m.month, m.totalTtcMicros]),
  );

describe('sales history and re-import', () => {
  it('clean sales, then the re-import set', async () => {
    const p = await withClean();
    const first = await importSales(p, salesInput('clean'));
    expect.soft(await salesOf(p, first)).toEqual(sets.clean.sales);
    expect.soft(await historyMonths(p)).toEqual(sets.clean.sales.months);

    const { plan } = await importCatalogue(p, catalogue('reimport'));
    expect.soft(plan.counts).toEqual(sets.reimport.plan);
    const second = await importSales(p, salesInput('reimport'));
    const { dayStatus, changedDays, ...want } = sets.reimport.sales;
    expect.soft(await salesOf(p, second)).toEqual(want);
    expect.soft(second.counts).toMatchObject(dayStatus);
    expect
      .soft(second.days.filter((d) => d.status === 'changed').map((d) => d.day))
      .toEqual(changedDays);
    expect.soft(await historyMonths(p)).toEqual(sets.reimport.historyMonthsAfterApply);
  });

  it('dirty sales on the clean catalogue', async () => {
    const p = await withClean();
    const plan = await importSales(p, salesInput('dirty'));
    expect.soft(await salesOf(p, plan)).toEqual(sets.dirtySales.sales);
  });
});
