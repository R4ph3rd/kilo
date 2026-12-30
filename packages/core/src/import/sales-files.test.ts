// F2: the same day coming from two chosen files is never added up without a choice.
import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv.js';
import { checkSalesFiles } from './sales-files.js';
import { aggregateSalesRows, buildSalesRows } from './sales.js';

const HEADERS = 'Date;Ticket;Code article;Designation;Quantite;Total TTC';
const MAP = { date: 0, ticketId: 1, externalId: 2, name: 3, quantity: 4, totalTtc: 5 };
const file = (name: string, ...lines: string[]) =>
  buildSalesRows(parseCsv(new TextEncoder().encode([HEADERS, ...lines].join('\n'))), MAP, name);

const A = ['05/03/2024;1;pk;Lentilles;4;10,00', '06/03/2024;2;riz;Riz;1;6,00'];
const total = (rows: ReturnType<typeof file>) =>
  aggregateSalesRows(rows, () => null).days.reduce((n, d) => n + d.totalTtcMicros, 0);

describe('checkSalesFiles', () => {
  it('counts the same file chosen twice once, and says which days', () => {
    const c = checkSalesFiles([...file('v.csv', ...A), ...file('v.csv', ...A)]);
    expect(c.files).toEqual(['v.csv', 'v.csv']);
    expect(c.repeatedFiles).toEqual([{ file: 1, sameAs: 0 }]);
    expect(c.conflicts.map((d) => [d.day, d.kind, d.counted])).toEqual([
      ['2024-03-05', 'identical', [0]],
      ['2024-03-06', 'identical', [0]],
    ]);
    expect(c.heldDays).toEqual([]);
    expect(total(c.rows)).toBe(16_000_000);
  });

  it('separates two files of one line with the same name', () => {
    const c = checkSalesFiles([...file('v.csv', A[0]!), ...file('v.csv', A[0]!)]);
    expect(c.files).toHaveLength(2);
    expect(total(c.rows)).toBe(10_000_000);
  });

  it('counts an identical day once, whatever the order of its lines and the other days', () => {
    const c = checkSalesFiles([
      ...file('a.csv', A[0]!, '05/03/2024;3;riz;Riz;1;6,00'),
      ...file('b.csv', '05/03/2024;3;riz;Riz;1;6,00', A[0]!, A[1]!),
    ]);
    expect(c.repeatedFiles).toEqual([]);
    expect(c.conflicts).toMatchObject([{ day: '2024-03-05', kind: 'identical', counted: [0] }]);
    expect(total(c.rows)).toBe(22_000_000);
  });

  const overlap = () => [
    ...file('a.csv', A[0]!),
    ...file('b.csv', '05/03/2024;9;pk;Lentilles;1;2,50', A[1]!),
  ];

  it('holds a day that two files tell differently, with what each file says', () => {
    const c = checkSalesFiles(overlap());
    expect(c.conflicts).toEqual([
      {
        day: '2024-03-05',
        kind: 'overlap',
        files: [
          { file: 0, lines: 1, totalTtcMicros: 10_000_000 },
          { file: 1, lines: 1, totalTtcMicros: 2_500_000 },
        ],
        sharedArticles: 1,
        counted: [],
      },
    ]);
    expect(c.heldDays).toEqual(['2024-03-05']);
    // one version stays for display, never the sum
    expect(total(c.rows)).toBe(16_000_000);
  });

  it('adds up or keeps one file only when the person says so', () => {
    const add = checkSalesFiles(overlap(), { '2024-03-05': [0, 1] });
    expect(add.heldDays).toEqual([]);
    expect(add.conflicts[0]!.counted).toEqual([0, 1]);
    expect(total(add.rows)).toBe(18_500_000);
    const second = checkSalesFiles(overlap(), { '2024-03-05': [1] });
    expect(total(second.rows)).toBe(8_500_000);
    expect(checkSalesFiles(overlap(), { '2024-03-05': [] }).heldDays).toEqual(['2024-03-05']);
    expect(() => checkSalesFiles(overlap(), { '2024-03-05': [2] })).toThrow(RangeError);
  });

  it('holds a day split between two files without a common article', () => {
    const c = checkSalesFiles([...file('a.csv', A[0]!), ...file('b.csv', '05/03/2024;9;riz;;1;6')]);
    expect(c.conflicts).toMatchObject([{ kind: 'overlap', sharedArticles: 0, counted: [] }]);
  });

  it('leaves a file split by period alone', () => {
    const rows = [...file('mars.csv', ...A), ...file('avril.csv', '01/04/2024;1;pk;L;1;2,50')];
    const c = checkSalesFiles(rows);
    expect(c.conflicts).toEqual([]);
    expect(c.repeatedFiles).toEqual([]);
    expect(c.rows).toEqual(rows);
  });

  it('does not repeat the rejected lines of a file chosen twice', () => {
    const bad = [...A, '31/02/2024;6;pk;Lentilles;1;2,50'];
    const c = checkSalesFiles([...file('v.csv', ...bad), ...file('v.csv', ...bad)]);
    expect(aggregateSalesRows(c.rows, () => null).rejected).toHaveLength(1);
  });
});
