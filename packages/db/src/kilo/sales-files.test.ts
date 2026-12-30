// F2: nothing is added up twice without an explicit choice, between chosen files and against
// what is already stored. F6: rows hidden by a quoted field are reported.
import { buildSalesRows, parseCsv, type SalesImportInput, type SalesRow } from '@kilo/core';
import { describe, expect, it } from 'vitest';
import type { SalesImportOptions } from './sales-commands.js';
import { makePos } from './test-util.js';

const HEADERS = 'Date;Ticket;Code article;Designation;Quantite;Total TTC';
const MAP = { date: 0, ticketId: 1, externalId: 2, name: 3, quantity: 4, totalTtc: 5 };
const file = (name: string, ...lines: string[]): SalesRow[] =>
  buildSalesRows(parseCsv(new TextEncoder().encode([HEADERS, ...lines].join('\n'))), MAP, name);
const input = (sales: SalesRow[], source = 'geskopro'): SalesImportInput => ({ source, sales });

const MARCH = ['05/03/2024;1;pk;Lentilles;4;10,00', '06/03/2024;2;riz;Riz;1;5,00'];
const OTHER_05 = '05/03/2024;9;pk;Lentilles;1;2,50';

const register = () => makePos({ start: '2026-03-10T09:00:00.000Z' });
type Reg = ReturnType<typeof register>;

async function run(p: Reg, i: SalesImportInput, options: SalesImportOptions = {}) {
  const plan = await p.kilo.planSalesImport(i, options);
  return { plan, res: await p.kilo.applySalesImport(plan) };
}
const stored = async (p: Reg) => (await p.kilo.queries.importedSalesHistory()).totalTtcMicros;

describe('the same day from two chosen files', () => {
  it('counts the same file chosen twice once', async () => {
    const p = register();
    const { plan, res } = await run(
      p,
      input([...file('v.csv', ...MARCH), ...file('v.csv', ...MARCH)]),
    );
    expect(plan.files).toEqual(['v.csv', 'v.csv']);
    expect(plan.repeatedFiles).toEqual([{ file: 1, sameAs: 0 }]);
    expect(plan.fileConflicts.map((c) => [c.day, c.kind])).toEqual([
      ['2024-03-05', 'identical'],
      ['2024-03-06', 'identical'],
    ]);
    expect(plan.totalTtcMicros).toBe(15_000_000);
    expect(plan.months[0]).toMatchObject({ fileTotalTtcMicros: 15_000_000, days: 2 });
    expect(res.written).toBe(2);
    expect(await stored(p)).toBe(15_000_000);
  });

  const overlap = () => input([...file('a.csv', ...MARCH), ...file('b.csv', OTHER_05)]);

  it('writes nothing for an overlapping day without a choice', async () => {
    const p = register();
    const { plan, res } = await run(p, overlap());
    expect(plan.days.map((d) => d.status)).toEqual(['file_overlap', 'new']);
    expect(plan.counts.file_overlap).toBe(1);
    expect(plan.months[0]!.keptTotalTtcMicros).toBe(5_000_000);
    expect(res).toMatchObject({ written: 1, excluded: 1 });
    expect(await stored(p)).toBe(5_000_000);
  });

  it('follows the choice of the person, and applying again writes nothing', async () => {
    const p = register();
    const options = { dayFiles: { '2024-03-05': [0, 1] } };
    await run(p, overlap(), options);
    expect(await stored(p)).toBe(17_500_000);
    expect((await run(p, overlap(), options)).res.written).toBe(0);
    await run(p, overlap(), { dayFiles: { '2024-03-05': [1] } });
    expect(await stored(p)).toBe(7_500_000);
  });

  it('refuses a choice that names no file of the day', async () => {
    const p = register();
    for (const bad of [[7], [0.5], 'all'])
      await expect(
        p.kilo.planSalesImport(overlap(), { dayFiles: { '2024-03-05': bad as number[] } }),
      ).rejects.toMatchObject({ code: 'invalid_input' });
  });
});

describe('against what is already stored', () => {
  it('says when a stored day is identical or would be replaced', async () => {
    const p = register();
    await run(p, input(file('a.csv', ...MARCH)));
    const { plan } = await run(p, input(file('b.csv', OTHER_05, MARCH[1]!)));
    expect(plan.storedConflicts).toEqual([
      {
        day: '2024-03-05',
        source: 'geskopro',
        sameSource: true,
        kind: 'overlap',
        storedTotalTtcMicros: 10_000_000,
      },
      {
        day: '2024-03-06',
        source: 'geskopro',
        sameSource: true,
        kind: 'identical',
        storedTotalTtcMicros: 5_000_000,
      },
    ]);
    // replaced, never added
    expect(await stored(p)).toBe(7_500_000);
  });

  it('does not add a day stored under another source without a choice', async () => {
    const p = register();
    await run(p, input(file('a.csv', ...MARCH)));
    const again = input(file('a.csv', ...MARCH), 'autre');
    const { plan, res } = await run(p, again);
    expect(plan.days.map((d) => d.status)).toEqual(['other_source', 'other_source']);
    expect(plan.storedConflicts).toMatchObject([
      { day: '2024-03-05', source: 'geskopro', sameSource: false, kind: 'identical' },
      { day: '2024-03-06', source: 'geskopro', sameSource: false, kind: 'identical' },
    ]);
    expect(res.written).toBe(0);
    expect(await stored(p)).toBe(15_000_000);

    const forced = await run(p, again, { addToOtherSourceDays: ['2024-03-06'] });
    expect(forced.res.written).toBe(1);
    expect(await stored(p)).toBe(20_000_000);
    // once added, the day belongs to the source like any other
    expect((await run(p, again)).plan.days.map((d) => d.status)).toEqual([
      'other_source',
      'unchanged',
    ]);
  });
});

describe('rows hidden by a quoted field', () => {
  it('are reported by the sales plan', async () => {
    const p = register();
    const sales = file(
      'v.csv',
      '05/03/2024;1;pk;"Lentilles;1;2,50',
      '05/03/2024;2;riz";1;5,00;x;y',
    );
    const plan = await p.kilo.planSalesImport(input(sales));
    expect(plan.swallowedRows).toEqual([{ file: 'v.csv', line: 2, rows: 1 }]);
  });
});

describe('a sales day that does not exist', () => {
  it('is rejected when the file is read', () => {
    const rows = file('v.csv', '31/02/2026;1;pk;L;1;2,50', '2026-02-31;2;pk;L;1;2,50');
    for (const r of rows) {
      expect(r.day).toBeUndefined();
      expect(r.issues).toMatchObject([{ code: 'invalid_date' }]);
    }
  });

  it('is refused by the command when the rows were built otherwise', async () => {
    const p = register();
    for (const day of ['2026-02-31', '2025-13-01', 'hier']) {
      const rows = file('v.csv', ...MARCH).map((r) => ({ ...r, day }));
      await expect(p.kilo.planSalesImport(input(rows))).rejects.toMatchObject({
        code: 'invalid_input',
      });
    }
    const plan = await p.kilo.planSalesImport(input(file('v.csv', ...MARCH)));
    plan.input.sales[0]!.day = '2026-02-31';
    await expect(p.kilo.applySalesImport(plan)).rejects.toMatchObject({ code: 'invalid_input' });
    expect(await stored(p)).toBe(0);
  });
});
