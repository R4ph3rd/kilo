import { describe, expect, it } from 'vitest';
import {
  aliasKey,
  decodeScan,
  gtinCheckDigitValid,
  parseGs1Date,
  WEIGHT_LAYOUT,
} from './decode.js';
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
    expect(decodeScan('(89)123').errors).toContain('unknown_ai');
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
    const d = decodeScan(']C1' + '0109506000134353' + '10A');
    expect(d.kind).toBe('unknown');
    expect(d.errors).toContain('bad_check_digit');
  });
  it('duplicate AI flagged', () => {
    expect(decodeScan(`01${G14}10A${GS}10B`).errors).toContain('duplicate_ai_10');
  });
  it('unknown AI stops parsing', () => {
    expect(decodeScan('89XYZ' + GS).errors).toEqual([]);
    expect(decodeScan(`]C189XYZ`).kind).toBe('qr');
    expect(decodeScan(`${GS}89XYZ`).errors).toContain('unknown_ai');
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
  it('513 chars rejected, 512 accepted length-wise', () => {
    expect(decodeScan('1'.repeat(513)).errors).toContain('too_long');
    expect(decodeScan('1'.repeat(512)).errors).not.toContain('too_long');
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

describe('GS1 Digital Link', () => {
  it('extracts GTIN, lot, dates and weight', () => {
    const d = decodeScan(`https://brand.example/01/${G14}/10/AB%2F12?17=261231&3103=001500`);
    expect(d).toMatchObject({
      kind: 'gs1',
      digitalLink: true,
      gtin: G14,
      lot: 'AB/12',
      expiry: { date: '2026-12-31', kind: 'DLC' },
      netWeightGrams: 1500,
      errors: [],
    });
  });
  it('accepts a 13-digit GTIN, an upper-case URL and foreign parameters', () => {
    expect(decodeScan(`HTTPS://ID.EXAMPLE/01/${EAN13}?utm_source=x&linkType=all`)).toMatchObject({
      gtin: '0' + EAN13,
      errors: [],
    });
    expect(decodeScan(`]Q1https://a.fr/01/${EAN13}/`).gtin).toBe('0' + EAN13);
  });
  it('rejects bad attributes like an element string', () => {
    expect(decodeScan(`https://a.fr/01/${G14}?17=261331`).errors).toContain('bad_date_ai_17');
    expect(decodeScan(`https://a.fr/01/${G14}/10/${'A'.repeat(21)}`).errors).toContain(
      'bad_length_ai_10',
    );
    expect(decodeScan(`https://a.fr/01/${G14}/10/A?10=B`).errors).toContain('duplicate_ai_10');
  });
  it('keeps a wrong check digit or any other URL as a proprietary QR', () => {
    const bad = decodeScan('https://a.fr/01/4006381333932');
    expect(bad).toMatchObject({ kind: 'qr', errors: [], warnings: ['bad_check_digit'] });
    expect(bad.gtin).toBeUndefined();
    for (const url of ['https://a.fr/p/123', 'https://a.fr/01/12', `https://a.fr/x/01/${G14}`]) {
      expect(decodeScan(url)).toMatchObject({ kind: 'qr', errors: [] });
    }
  });
});

describe('tolerated and unknown AIs', () => {
  it.each(['240', '241', '250', '251', '400', '420', '427', '710', '716', '90', '91', '99'])(
    'AI %s does not reject the GTIN',
    (ai) => {
      const d = decodeScan(`01${G14}${ai}123${GS}10LOT`);
      expect(d).toMatchObject({ kind: 'gs1', gtin: G14, lot: 'LOT', errors: [] });
      expect(d.otherAis).toEqual({ [ai]: '123' });
      expect(d.warnings).toBeUndefined();
    },
  );
  it('reads fixed-length 4xx AIs without a separator', () => {
    const d = decodeScan(`01${G14}4101234567890128422250` + `17261231`);
    expect(d.otherAis).toEqual({ '410': '1234567890128', '422': '250' });
    expect(d.expiry?.date).toBe('2026-12-31');
  });
  it('keeps the GTIN on an unknown AI and invents no lot or date', () => {
    for (const code of [`01${G14}89XX10LOT17261231`, `(01)${G14}(89)XX(10)LOT`]) {
      const d = decodeScan(code);
      expect(d).toMatchObject({ kind: 'gs1', gtin: G14, errors: [], warnings: ['unknown_ai'] });
      expect(d.lot).toBeUndefined();
      expect(d.expiry).toBeUndefined();
    }
  });
  it('an over-long tolerated AI after the GTIN is only a warning', () => {
    const d = decodeScan(`01${G14}240${'A'.repeat(31)}`);
    expect(d).toMatchObject({ kind: 'gs1', gtin: G14, warnings: ['bad_length_ai_240'] });
  });
});

describe('leading raw GS', () => {
  it('is GS1 without a symbology identifier', () => {
    expect(decodeScan(`${GS}01${G14}10L1`)).toMatchObject({ kind: 'gs1', gtin: G14, lot: 'L1' });
    expect(decodeScan(`${GS}10-ABC`)).toMatchObject({ kind: 'gs1', lot: '-ABC' });
  });
});

describe('GS1 evidence', () => {
  it.each(['10-ABC', '10 ABC', '10/22', '1012 bis', '21XYZ', '(A) carton', '3012345', '01-2345'])(
    '%s is a proprietary code',
    (code) => {
      const d = decodeScan(code);
      expect(d).toMatchObject({ kind: 'qr', errors: [] });
      expect(d.lot).toBeUndefined();
    },
  );
  it.each([
    '10245',
    '10LOT42',
    '11260101A',
    '13260101A',
    '15270630A',
    '17261231A',
    '1726123110LOT',
    '21XYZ',
    '3012',
    '3712',
    '3103005000',
    '0109506000134353',
  ])('%s without evidence is kept whole', (code) => {
    const d = decodeScan(code);
    expect(d).toMatchObject({ kind: 'qr', raw: code, errors: [], gs1Evidence: false });
    expect(d.lot).toBeUndefined();
    expect(d.expiry).toBeUndefined();
    expect(d.netWeightGrams).toBeUndefined();
    expect(aliasKey(d)).toEqual({ key: code, codeType: 'QR' });
  });
  it.each([
    [']C110245'],
    [']d210245'],
    [']Q310245'],
    [']e010245'],
    [`${GS}10245`],
    [`10245${GS}17261231`],
    ['10245<GS>17261231'],
    ['10245|17261231'],
    ['10245~17261231'],
    ['(10)245'],
  ])('%j is read as a lot', (code) => {
    expect(decodeScan(code)).toMatchObject({ kind: 'gs1', lot: '245', gs1Evidence: true });
  });
  it('takes a Digital Link or a valid GTIN in the element string as evidence', () => {
    for (const code of [
      `https://a.fr/01/${G14}/10/245`,
      `01${G14}10245`,
      `1726123101${G14}10245`,
    ]) {
      expect(decodeScan(code)).toMatchObject({ gtin: G14, lot: '245', gs1Evidence: true });
    }
    expect(decodeScan(`02${G14}10245`)).toMatchObject({ lot: '245', gs1Evidence: true });
    expect(decodeScan(`01${G14}10é`)).toMatchObject({ gs1Evidence: true });
  });
  it('has no evidence on a plain GTIN or a QR', () => {
    for (const code of [EAN13, 'https://a.fr/p', 'KILO-BIN:b1', '']) {
      expect(decodeScan(code).gs1Evidence).toBe(false);
    }
  });
  it('still reads separated elements without a GTIN', () => {
    expect(decodeScan(`240REF${GS}10L`)).toMatchObject({ kind: 'gs1', lot: 'L' });
  });
});

describe('long and accented QR text', () => {
  it('accepts 512 characters with accents', () => {
    const code = 'Crème brûlée - '.padEnd(512, 'é');
    expect(decodeScan(code)).toMatchObject({ kind: 'qr', raw: code, errors: [] });
  });
  it('still refuses control characters', () => {
    for (const c of ['\t', '\n', '\x7f', '\x85', '\u2028', '\ud800']) {
      expect(decodeScan(`café${c}`).errors).toContain('invalid_chars');
    }
  });
  it('refuses accents inside a GS1 element string', () => {
    expect(decodeScan(`01${G14}10é`).errors).toContain('invalid_chars');
  });
});

describe('aliasKey', () => {
  const key = (raw: string) => aliasKey(decodeScan(raw));

  it('is the GTIN-14 when there is one, whatever the lot or date', () => {
    expect(key(EAN13)).toEqual({ key: '0' + EAN13, codeType: 'EAN-13' });
    expect(key(`01${G14}10A`)).toEqual({ key: G14, codeType: 'GS1-128' });
    expect(key(`]d201${G14}10B`)).toEqual({ key: G14, codeType: 'DataMatrix' });
    expect(key(`https://a.fr/01/${G14}/10/C`)).toEqual({ key: G14, codeType: 'QR' });
  });
  it('is the raw text of a QR or proprietary code', () => {
    expect(key('https://a.fr/p/é')).toEqual({ key: 'https://a.fr/p/é', codeType: 'QR' });
    expect(key('10-ABC')).toEqual({ key: '10-ABC', codeType: 'QR' });
  });
  it('keeps the exact digits of an in-store code, the item part apart', () => {
    const code = withCheck('212345000799');
    expect(key(code)).toEqual({
      key: code,
      codeType: 'EAN-13',
      weighedKey: withCheck('212345000000'),
    });
    expect(key(withCheck('212345001250'))?.weighedKey).toBe(key(code)?.weighedKey);
    expect(key(withCheck('212345001250'))?.key).not.toBe(code);
    expect(key(withCheck('212346000799'))?.weighedKey).not.toBe(key(code)?.weighedKey);
    expect(key(`]E0${code}`)?.key).toBe(code);
  });
  it('never merges three in-store codes that differ in the amount digits', () => {
    const codes = ['2000000000015', '2000000000022', '2000000000039'];
    expect(codes.map((c) => key(c)?.key)).toEqual(codes);
    expect(codes.map((c) => key(c)?.weighedKey)).toEqual(Array(3).fill('2000000000008'));
  });
  it('is the 13 digits of a prefix-2 code when no weighed layout applies', () => {
    const code = withCheck('212345000799');
    const d = decodeScan(code, { weighedLayout: { pattern: 'none' } });
    expect(aliasKey(d)).toEqual({ key: code, codeType: 'EAN-13' });
  });
  it('uses the stable AIs of GS1 without GTIN', () => {
    expect(key(`]C191ZZ${GS}240REF${GS}10LOT`)).toEqual({
      key: '(240)REF(91)ZZ',
      codeType: 'GS1-128',
    });
    expect(key('(10)L(240)REF(91)ZZ')?.key).toBe('(240)REF(91)ZZ');
  });
  it('is null without a stable identity', () => {
    for (const raw of [
      ']C110LOT42',
      `17261231${GS}10LOT`,
      `]C1400PO1`,
      '4006381333932',
      'KILO-BIN:b1',
      'KILO-TICKET:abc',
      '',
    ]) {
      expect(key(raw)).toBeNull();
    }
  });
});
