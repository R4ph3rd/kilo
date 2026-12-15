import { describe, expect, it } from 'vitest';
import { decodeScan, gtinCheckDigitValid, parseGs1Date, WEIGHT_LAYOUT } from './decode.js';
import { withCheck } from './helpers.test-util.js';

const GS = '\x1d';
const G14 = '09506000134352';
const EAN13 = '4006381333931';

describe('check digits', () => {
  it('validates known GTINs', () => {
    expect(gtinCheckDigitValid(EAN13)).toBe(true);
    expect(gtinCheckDigitValid(G14)).toBe(true);
    expect(gtinCheckDigitValid('96385074')).toBe(true);
    expect(gtinCheckDigitValid('036000291452')).toBe(true);
  });
  it('rejects wrong digit and wrong length', () => {
    expect(gtinCheckDigitValid('4006381333932')).toBe(false);
    expect(gtinCheckDigitValid('12345')).toBe(false);
  });
});

describe('plain GTINs', () => {
  it('decodes EAN-13', () => {
    const d = decodeScan(EAN13);
    expect(d).toMatchObject({ kind: 'ean13', gtin: '0' + EAN13, errors: [] });
  });
  it('decodes EAN-8 padded to 14', () => {
    expect(decodeScan('96385074')).toMatchObject({ kind: 'ean8', gtin: '00000096385074' });
  });
  it('decodes UPC-A', () => {
    expect(decodeScan('036000291452')).toMatchObject({ kind: 'upca', gtin: '00036000291452' });
  });
  it('decodes GTIN-14', () => {
    expect(decodeScan(G14)).toMatchObject({ kind: 'gtin14', gtin: G14 });
  });
  it('bad check digit gives unknown with error', () => {
    const d = decodeScan('4006381333932');
    expect(d.kind).toBe('unknown');
    expect(d.gtin).toBeUndefined();
    expect(d.errors).toContain('bad_check_digit');
  });
  it('EAN-13 with symbology id ]E0', () => {
    expect(decodeScan(']E0' + EAN13)).toMatchObject({ kind: 'ean13', gtin: '0' + EAN13 });
  });
  it('other digit string is a proprietary code', () => {
    expect(decodeScan('12345')).toMatchObject({ kind: 'qr', errors: [] });
  });
});

describe('GS1 element strings', () => {
  const full = `01${G14}17261231103456AB${GS}3102001250`;
  it('decodes GTIN, DLC, lot, weight', () => {
    // lot variable at end would swallow; put lot last instead
    const s = `01${G14}17261231310200125010LOT42`;
    expect(decodeScan(s)).toMatchObject({
      kind: 'gs1',
      gtin: G14,
      lot: 'LOT42',
      expiry: { date: '2026-12-31', kind: 'DLC' },
      netWeightGrams: 12500,
      errors: [],
    });
  });
  it('variable lot terminated by GS then more AIs', () => {
    const d = decodeScan(`01${G14}10AB12${GS}17261231`);
    expect(d).toMatchObject({
      kind: 'gs1',
      lot: 'AB12',
      expiry: { date: '2026-12-31', kind: 'DLC' },
    });
  });
  it('without GS the lot swallows following chars (end of string)', () => {
    expect(full.includes(GS)).toBe(true);
    const d = decodeScan(full);
    expect(d.lot).toBe('3456AB');
    expect(d.netWeightGrams).toBe(12500);
  });
  it('symbology prefix ]C1', () => {
    expect(decodeScan(`]C101${G14}10X1`)).toMatchObject({ kind: 'gs1', gtin: G14, lot: 'X1' });
  });
  it('symbology prefix ]d2', () => {
    expect(decodeScan(`]d201${G14}15270630`)).toMatchObject({
      kind: 'gs1',
      expiry: { date: '2027-06-30', kind: 'DDM' },
    });
  });
  it('symbology prefix ]Q3 with GS1 content', () => {
    expect(decodeScan(`]Q301${G14}10Q`)).toMatchObject({ kind: 'gs1', lot: 'Q' });
  });
  it(']Q3 with non-GS1 content is qr', () => {
    expect(decodeScan(']Q3hello world')).toMatchObject({ kind: 'qr', errors: [] });
  });
  it('parenthesised form', () => {
    const d = decodeScan(`(01)${G14}(10)LOT9(17)260930(3103)001500`);
    expect(d).toMatchObject({
      kind: 'gs1',
      gtin: G14,
      lot: 'LOT9',
      expiry: { date: '2026-09-30', kind: 'DLC' },
      netWeightGrams: 1500,
    });
  });
  it('parenthesised malformed', () => {
    expect(decodeScan('(01)abc').kind).toBe('unknown');
    expect(decodeScan('(99)123').errors).toContain('unknown_ai');
  });
  it.each([
    ['<GS>', '<GS>'],
    ['|', '|'],
    ['~', '~'],
  ])('HID substitution %s', (_n, sub) => {
    const d = decodeScan(`01${G14}10LOT1${sub}17270101`);
    expect(d).toMatchObject({ kind: 'gs1', lot: 'LOT1', expiry: { date: '2027-01-01' } });
  });
  it('AI 17 day 00 is last day of month', () => {
    expect(decodeScan(`01${G14}17260200`).expiry?.date).toBe('2026-02-28');
    expect(decodeScan(`01${G14}17280200`).expiry?.date).toBe('2028-02-29');
    expect(decodeScan(`01${G14}17261100`).expiry?.date).toBe('2026-11-30');
  });
  it('AI 15 is DDM, AI 17 wins when both', () => {
    expect(decodeScan(`01${G14}15260630`).expiry?.kind).toBe('DDM');
    expect(decodeScan(`01${G14}15260630${'17261231'}`).expiry).toEqual({
      date: '2026-12-31',
      kind: 'DLC',
    });
  });
  it('invalid dates', () => {
    expect(decodeScan(`01${G14}17261331`).errors).toContain('bad_date_ai_17');
    expect(decodeScan(`01${G14}17260230`).errors).toContain('bad_date_ai_17');
    expect(parseGs1Date('abc')).toBeNull();
  });
  it.each([
    ['3100', '000750', 750000],
    ['3101', '000750', 75000],
    ['3102', '001250', 12500],
    ['3103', '001250', 1250],
  ])('AI %s weight', (ai, v, g) => {
    expect(decodeScan(`01${G14}${ai}${v}`).netWeightGrams).toBe(g);
  });
  it('AI 3104 exact only', () => {
    expect(decodeScan(`01${G14}310400125${'0'}`).netWeightGrams).toBe(125);
    expect(decodeScan(`01${G14}310400125${'5'}`).errors).toContain('weight_not_integer_grams');
  });
  it('lot over 20 chars is an error', () => {
    const d = decodeScan(`01${G14}10${'A'.repeat(21)}`);
    expect(d.kind).toBe('unknown');
    expect(d.errors).toContain('bad_length_ai_10');
  });
  it('lot exactly 20 chars is fine', () => {
    expect(decodeScan(`01${G14}10${'A'.repeat(20)}`).lot).toHaveLength(20);
  });
  it('truncated fixed AI', () => {
    expect(decodeScan(`01${G14}1726`).errors).toContain('bad_length_ai_17');
  });
  it('bad GTIN check digit inside GS1', () => {
    const d = decodeScan('0109506000134353' + '10A');
    expect(d.kind).toBe('unknown');
    expect(d.errors).toContain('bad_check_digit');
  });
  it('duplicate AI flagged', () => {
    expect(decodeScan(`01${G14}10A${GS}10B`).errors).toContain('duplicate_ai_10');
  });
  it('unknown AI stops parsing', () => {
    expect(decodeScan(`01${G14}99XYZ`).errors).toContain('unknown_ai');
  });
});

describe('internal codes', () => {
  it('bin QR', () => {
    expect(decodeScan('KILO-BIN:bac-07')).toMatchObject({ kind: 'internal', binId: 'bac-07' });
  });
  it('bin QR with symbology prefix', () => {
    expect(decodeScan(']Q3KILO-BIN:abc')).toMatchObject({ kind: 'internal', binId: 'abc' });
  });
  it('bad bin id', () => {
    expect(decodeScan('KILO-BIN:').errors).toContain('bad_bin_id');
    expect(decodeScan('KILO-BIN:a b').errors).toContain('bad_bin_id');
  });
});

describe('weighed in-store labels', () => {
  it('price label, cents to micros', () => {
    const body = '2' + '12345' + '000799' + '';
    const code = withCheck(body); // 13 digits
    expect(code).toHaveLength(13);
    const d = decodeScan(code);
    expect(d.kind).toBe('ean13');
    expect(d.embedded).toEqual({ type: 'price', itemCode: '12345', value: 7_990_000 });
    expect(d.gtin).toBeUndefined();
  });
  it('weight label in grams', () => {
    const code = withCheck('2' + '00042' + '001250');
    const d = decodeScan(code, { weighedLayout: WEIGHT_LAYOUT });
    expect(d.embedded).toEqual({ type: 'weight', itemCode: '00042', value: 1250 });
  });
  it('custom layout', () => {
    const code = withCheck('2' + '1234' + '5678901');
    const d = decodeScan(code, { weighedLayout: { pattern: '2IIIIWWWWWWWC' } });
    expect(d.embedded).toEqual({ type: 'weight', itemCode: '1234', value: 5678901 });
  });
  it('bad check digit rejected', () => {
    const code = withCheck('2' + '12345' + '000799');
    const bad = code.slice(0, 12) + String((Number(code[12]) + 1) % 10);
    expect(decodeScan(bad).errors).toContain('bad_check_digit');
  });
  it('non-2 EAN-13 has no embedded', () => {
    expect(decodeScan(EAN13).embedded).toBeUndefined();
  });
});

describe('input validation', () => {
  it('empty', () => {
    expect(decodeScan('').errors).toContain('empty');
  });
  it('control chars', () => {
    expect(decodeScan('4006381333931\x00').errors).toContain('invalid_chars');
    expect(decodeScan('abc\r\n').errors).toContain('invalid_chars');
    expect(decodeScan('\x1b[31m').kind).toBe('unknown');
  });
  it('non-ASCII', () => {
    expect(decodeScan('café').errors).toContain('invalid_chars');
  });
  it('129 chars rejected, 128 accepted length-wise', () => {
    expect(decodeScan('1'.repeat(129)).errors).toContain('too_long');
    expect(decodeScan('1'.repeat(128)).errors).not.toContain('too_long');
  });
  it('10 KB string', () => {
    const d = decodeScan('A'.repeat(10_240));
    expect(d.kind).toBe('unknown');
    expect(d.errors).toEqual(['too_long']);
  });
  it('non-string', () => {
    expect(decodeScan(undefined as unknown as string).errors).toContain('empty');
  });
  it('prototype-ish text is inert', () => {
    expect(decodeScan('__proto__')).toMatchObject({ kind: 'qr', raw: '__proto__' });
  });
  it('lone symbology id', () => {
    expect(decodeScan(']C1').errors).toContain('empty');
  });
});
