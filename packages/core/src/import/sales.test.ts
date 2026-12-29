import { describe, expect, it } from 'vitest';
import { validateEventPayload } from '../events/payload.js';
import { parseCsv } from './csv.js';
import {
  aggregateSalesRows,
  buildSalesRows,
  parseSaleDay,
  suggestSalesMapping,
  type SalesColumnMapping,
  type SalesMatch,
} from './sales.js';

const csv = (lines: string[]) => parseCsv(new TextEncoder().encode(lines.join('\n')));

const HEADERS =
  'Date;Ticket;Code article;Designation;Quantite;Total TTC;Client;Vendeur;Mode de paiement';
const MAP: SalesColumnMapping = {
  date: 0,
  ticketId: 1,
  externalId: 2,
  name: 3,
  quantity: 4,
  totalTtc: 5,
};

const rows = (...lines: string[]) => buildSalesRows(csv([HEADERS, ...lines]), MAP, 'v.csv');
const match = (id: string | undefined): SalesMatch | null =>
  id === 'A1' ? { productId: 'p1', name: 'Riz', saleUnit: 'kg' } : null;
const aggregate = (r: ReturnType<typeof rows>) => aggregateSalesRows(r, (x) => match(x.externalId));

describe('parseSaleDay', () => {
  it('reads dates and date times as Paris days', () => {
    const day = (s: string) => {
      const r = parseSaleDay(s);
      return r.ok ? r.value : r.code;
    };
    expect(day('05/03/2024')).toBe('2024-03-05');
    expect(day('05/03/2024 23:59:59')).toBe('2024-03-05');
    expect(day('2024-03-05T23:30:00Z')).toBe('2024-03-06');
    expect(day('2024-07-05 22:30+00:00')).toBe('2024-07-06');
    expect(day('2024-07-05 23:30')).toBe('2024-07-05');
    expect(day('31/02/2024')).toBe('invalid_date');
    expect(day('45000')).toBe('invalid_date');
    expect(day('05/03/2024 25:00')).toBe('invalid_date');
  });
});

describe('sales mapping and rows', () => {
  it('never proposes or reads customer, cashier or payment columns', () => {
    const s = suggestSalesMapping(HEADERS.split(';'));
    expect(s.mapping).toEqual(MAP);
    expect(s.customerDataColumns).toEqual([6]);
    expect(s.excludedColumns).toEqual([7, 8]);
    const file = csv([HEADERS, '05/03/2024;1;A1;Riz;1;3,00;Mme X;Paul;CB']);
    const built = buildSalesRows(file, { ...MAP, name: 6, ticketId: 7 }, 'v.csv');
    expect(built[0]!.issues.map((i) => i.code)).toEqual([
      'personal_data_column',
      'personal_data_column',
    ]);
    expect(JSON.stringify(aggregate(built).days)).not.toMatch(/Mme X|Paul|CB/);
  });

  it('flags ambiguous dates when the file shows month-first dates', () => {
    const r = rows(
      '03/25/2024;1;A1;Riz;1;3,00',
      '04/05/2024;2;A1;Riz;1;3,00',
      '05/05/2024;3;A1;Riz;1;3,00',
    );
    expect(r.map((x) => x.issues.map((i) => i.code))).toEqual([
      ['invalid_date'],
      ['ambiguous_date'],
      [],
    ]);
  });

  it('rejects lines without amount, date, quantity or article', () => {
    const r = rows(';1;A1;Riz;1;3', '05/03/2024;1;A1;Riz;x;3', '05/03/2024;1;;;1;3');
    const a = aggregate(r);
    expect(a.days).toEqual([]);
    expect(a.rejected.map((x) => x.totalTtcMicros)).toEqual([3_000_000, 3_000_000, 3_000_000]);
  });
});

describe('aggregateSalesRows', () => {
  const lines = [
    '05/03/2024 10:00;1;A1;Riz;0,350;1,05',
    '05/03/2024 11:00;2;A1;Riz;1,000;3,00',
    '05/03/2024 12:00;3;A1;Riz;-0,350;-1,05',
    '05/03/2024 12:05;3;Z9;Inconnu;2;5,00',
    '06/03/2024;4;;Divers;1;2,00',
  ];

  it('sums per day and article, nets refunds, keeps unmatched revenue, counts tickets', () => {
    const a = aggregate(rows(...lines));
    expect(a.days.map((d) => [d.day, d.ticketCount, d.totalTtcMicros, d.lines])).toEqual([
      ['2024-03-05', 3, 8_000_000, 4],
      ['2024-03-06', 1, 2_000_000, 1],
    ]);
    expect(a.days[0]!.rows).toEqual([
      {
        productId: 'p1',
        externalId: 'A1',
        label: 'Riz',
        quantity: 1000,
        unit: 'kg',
        totalTtcMicros: 3_000_000,
      },
      {
        productId: null,
        externalId: 'Z9',
        label: 'Inconnu',
        quantity: 2000,
        unit: 'piece',
        totalTtcMicros: 5_000_000,
      },
    ]);
    expect(a.unmatched.map((u) => [u.label, u.totalTtcMicros])).toEqual([
      ['Inconnu', 5_000_000],
      ['Divers', 2_000_000],
    ]);
  });

  it('does not depend on the order of the lines', () => {
    expect(aggregate(rows(...[...lines].reverse())).days).toEqual(aggregate(rows(...lines)).days);
  });
});

describe('sales_history.imported guard', () => {
  const payload = {
    source: 'geskopro',
    importId: 'i1',
    day: '2024-03-05',
    rows: [{ productId: null, label: 'x', quantity: -1, unit: 'kg', totalTtcMicros: -5 }],
  };
  const check = (p: unknown) => validateEventPayload('sales_history.imported', p);

  it('is closed: no customer, cashier or payment field gets in', () => {
    expect(check(payload)).toBeUndefined();
    expect(check({ ...payload, cashierId: 'u' })).toContain('unknown field');
    expect(check({ ...payload, rows: [{ ...payload.rows[0], customer: 'x' }] })).toContain(
      'unknown field',
    );
    expect(check({ ...payload, rows: [] })).toContain('rows');
    expect(check({ ...payload, day: '2024-02-30' })).toContain('YYYY-MM-DD');
    expect(check({ ...payload, rows: [{ ...payload.rows[0], totalTtcMicros: 1.5 }] })).toContain(
      'integer',
    );
  });
});
