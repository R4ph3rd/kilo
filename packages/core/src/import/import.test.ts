import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv.js';
import { suggestMapping } from './mapping.js';
import { buildProductRows, buildStockRows, buildSupplierRows } from './rows.js';
import {
  parseAllergens,
  parseDecimal,
  parseFrenchDate,
  parsePriceMicros,
  parseScaled,
  parseVatBps,
} from './values.js';

const utf8 = (s: string) => new TextEncoder().encode(s);
const latin = (s: string) => Uint8Array.from([...s], (c) => (c === '€' ? 0x80 : c.charCodeAt(0)));

describe('parseCsv', () => {
  it('reads UTF-8 with and without BOM', () => {
    for (const bom of ['', '\ufeff']) {
      const csv = parseCsv(utf8(`${bom}Code;Désignation\n0012;Pâtes\n`));
      expect(csv.encoding).toBe('utf-8');
      expect(csv.headers).toEqual(['Code', 'Désignation']);
      expect(csv.rows).toEqual([{ line: 2, cells: ['0012', 'Pâtes'] }]);
    }
  });

  it('falls back to Windows-1252', () => {
    const csv = parseCsv(latin('Nom;Prix\r\nCafé moulu;2€\r\n'));
    expect(csv.encoding).toBe('windows-1252');
    expect(csv.rows[0]!.cells).toEqual(['Café moulu', '2€']);
  });

  it.each([
    [';', 'a;b;c'],
    [',', 'a,b,c'],
    ['\t', 'a\tb\tc'],
  ])('detects the separator %j', (sep, header) => {
    const csv = parseCsv(utf8(`${header}\n`));
    expect(csv.separator).toBe(sep);
    expect(csv.headers).toEqual(['a', 'b', 'c']);
  });

  it('keeps quoted separators, quotes and newlines, and counts physical lines', () => {
    const csv = parseCsv(utf8('a;b\n"x;""y""\nz";1\n\n;\nlast;2'));
    expect(csv.rows).toEqual([
      { line: 2, cells: ['x;"y"\nz', '1'] },
      { line: 6, cells: ['last', '2'] },
    ]);
  });

  it('reports an unterminated quote and a UTF-16 file', () => {
    expect(parseCsv(utf8('a\n"oops')).issues[0]).toMatchObject({
      code: 'unterminated_quote',
      line: 2,
    });
    expect(parseCsv(new Uint8Array([0xff, 0xfe, 0x61, 0])).issues[0]!.code).toBe(
      'unsupported_encoding',
    );
  });
});

describe('values', () => {
  it.each([
    ['1 234,50', '1234.5'],
    ['1\u00a0234.5', '1234.5'],
    ['1.234,56', '1234.56'],
    ['1,234.56', '1234.56'],
    ['-0,5 €', '-0.5'],
  ])('reads the number %s', (input, value) => {
    expect(parseDecimal(input)).toEqual({ ok: true, value });
  });

  it('refuses what it would have to guess', () => {
    expect(parseDecimal('3,01762E+12')).toEqual({ ok: false, code: 'scientific_notation' });
    expect(parseDecimal('1.23.4,5')).toEqual({ ok: false, code: 'invalid_number' });
    expect(parseDecimal('abc')).toEqual({ ok: false, code: 'invalid_number' });
    expect(parseScaled('1,2345', 3)).toEqual({ ok: false, code: 'too_many_decimals' });
  });

  it('turns prices into micro-euros exactly', () => {
    expect(parsePriceMicros('0,1')).toEqual({ ok: true, value: 100_000 });
    expect(parsePriceMicros('19,99')).toEqual({ ok: true, value: 19_990_000 });
    expect(parsePriceMicros('-1')).toEqual({ ok: false, code: 'negative_value' });
  });

  it.each([
    ['5,5', 550],
    ['5.5 %', 550],
    ['20', 2000],
    ['0,055', 550],
    ['0,2', 2000],
    ['2,1', 210],
    ['0', 0],
  ])('reads VAT %s', (input, value) => {
    expect(parseVatBps(input)).toEqual({ ok: true, value });
  });

  it('reads French dates and checks the calendar', () => {
    expect(parseFrenchDate('03/02/2027')).toEqual({ ok: true, value: '2027-02-03' });
    expect(parseFrenchDate('3.2.27')).toEqual({ ok: true, value: '2027-02-03' });
    expect(parseFrenchDate('31/02/2027').ok).toBe(false);
  });

  it('never reads missing allergen data as « none »', () => {
    expect(parseAllergens('Gluten, Soja')).toEqual(['Gluten', 'Soja']);
    expect(parseAllergens('Aucun allergène')).toEqual([]);
    for (const v of ['', 'NC', 'non renseigné', 'non', '-', '?'])
      expect(parseAllergens(v)).toBeUndefined();
  });
});

describe('suggestMapping', () => {
  it('suggests from French words and never proposes customer data', () => {
    const headers = [
      'Code article',
      'Désignation',
      'Famille',
      'TVA',
      'Code-barres',
      'Prix de vente TTC',
      'Nom client',
      'Téléphone',
      'Inconnu',
    ];
    const s = suggestMapping(headers, 'products');
    expect(s.mapping).toEqual({
      externalId: 0,
      name: 1,
      category: 2,
      vatRate: 3,
      gtin: 4,
      sellingPriceTtc: 5,
    });
    expect(s.customerDataColumns).toEqual([6, 7]);
    expect(suggestMapping(['Nom client'], 'suppliers').mapping).toEqual({});
  });
});

describe('row builders', () => {
  const csv = parseCsv(
    utf8(
      'Code;Nom;TVA;EAN;Prix;Stock;DLC;Client\n' +
        '007;Riz;5,5;3,01762E+12;2,50;12,5;01/06/2027;Mme X\n' +
        '008;Thé;abc;4006381333931;1,999;;;\n',
    ),
  );
  const mapping = { externalId: 0, name: 1, vatRate: 2, gtin: 3, sellingPriceTtc: 4 };

  it('keeps leading zeros, reports file, line and column, ignores unmapped columns', () => {
    const [a, b] = buildProductRows(csv, mapping, 'articles.csv');
    expect(a).toMatchObject({ externalId: '007', vatBps: 550, sellingPriceTtcMicros: 2_500_000 });
    expect(a!.gtin).toBeUndefined();
    expect(a!.issues).toEqual([
      {
        file: 'articles.csv',
        line: 2,
        column: 'EAN',
        code: 'scientific_notation',
        severity: 'warning',
      },
    ]);
    expect(JSON.stringify(a)).not.toContain('Mme X');
    expect(b!.issues.map((i) => [i.code, i.severity])).toEqual([
      ['invalid_vat', 'error'],
      ['price_not_cents', 'warning'],
    ]);
    expect(b!.allergens).toBeUndefined();
  });

  it('builds stock rows only where a quantity is given', () => {
    const rows = buildStockRows(csv, { externalId: 0, quantity: 5, expiry: 6 }, 's.csv');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ quantity: 12_500, expiry: '2027-06-01' });
  });

  it('drops a date readable both ways only in a file that shows month-first dates', () => {
    const stock = (...dates: string[]) =>
      buildStockRows(
        parseCsv(utf8(['Code;Qte;DLC', ...dates.map((d) => `A;1;${d}`)].join('\n'))),
        { externalId: 0, quantity: 1, expiry: 2 },
        's.csv',
      ).map((r) => [r.expiry, r.expiryText, ...r.issues.map((i) => i.code)]);
    expect(stock('03/04/2027', '23/04/2027')).toEqual([
      ['2027-04-03', undefined],
      ['2027-04-23', undefined],
    ]);
    expect(stock('03/04/2027', '04/23/2027', '06/06/2027', '2027-04-03')).toEqual([
      [undefined, '03/04/2027', 'ambiguous_date'],
      [undefined, '04/23/2027', 'invalid_date'],
      ['2027-06-06', undefined],
      ['2027-04-03', undefined],
    ]);
  });

  it('requires a supplier name', () => {
    const rows = buildSupplierRows(parseCsv(utf8('Code;Nom\n1;\n')), { name: 1 }, 'f.csv');
    expect(rows[0]!.issues[0]).toMatchObject({ code: 'missing_value', severity: 'error' });
  });
});

describe('parseCsv: a quoted field that swallows rows (F6)', () => {
  const header = 'Nom;Famille;Prix';

  it('reports the first line and counts the rows it hides', () => {
    const csv = parseCsv(
      utf8([header, '"Pates;a;1', 'Riz;b;2', 'Sel;c;3', '"Lait";d;4'].join('\n')),
    );
    expect(csv.rows).toHaveLength(1);
    expect(csv.issues).toEqual([
      { line: 2, column: 'Nom', code: 'swallowed_rows', severity: 'warning', hiddenRows: 3 },
    ]);
  });

  it('also between two neighbouring rows and between two different columns', () => {
    for (const lines of [
      ['"Pates;a;1', '"Riz";b;2'],
      ['Pates;"a;1', 'Riz";b;2'],
    ])
      expect(parseCsv(utf8([header, ...lines].join('\n'))).issues).toMatchObject([
        { line: 2, code: 'swallowed_rows', hiddenRows: 1 },
      ]);
  });

  it('accepts a legitimate field on several lines', () => {
    const csv = parseCsv(
      utf8([header, 'Miel;"12 rue A; bât. 2', '69000 Lyon";4', '"Riz', 'complet";b;2'].join('\n')),
    );
    expect(csv.issues).toEqual([]);
    expect(csv.rows).toHaveLength(2);
  });

  it('counts the rows behind a quote that is never closed', () => {
    const csv = parseCsv(utf8([header, '"Pates;a;1', 'Riz;b;2', ''].join('\r\n')));
    expect(csv.issues).toMatchObject([{ code: 'unterminated_quote', hiddenRows: 1 }]);
  });
});
