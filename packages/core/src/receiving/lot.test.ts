import { describe, expect, it } from 'vitest';
import { internalLotId, lineFromScan, validateLine, type ReceivingLine } from './lot.js';
import { decodeScan } from './decode.js';

const ok: ReceivingLine = {
  packCount: 2,
  netWeightGrams: 5000,
  priceMicros: 12_000_000,
  lotNumber: 'L1',
  expiry: '2027-01-01',
  expiryKind: 'DLC',
  receptionDate: '2026-12-15',
};
const codes = (r: ReturnType<typeof validateLine>) => r.errors.map((e) => e.code);

describe('internalLotId', () => {
  it('formats', () => {
    expect(internalLotId({ date: '2026-12-15', supplierCode: 'bio', productCode: 'tomate' })).toBe(
      '20261215-BIO-TOMATE',
    );
  });
  it('sanitises and strips accents', () => {
    expect(
      internalLotId({
        date: '2026-12-15',
        supplierCode: 'Éts. Dupont',
        productCode: 'pomme-golden/12',
      }),
    ).toBe('20261215-ETSD-POMMEG');
  });
  it('max 20 characters', () => {
    const id = internalLotId({
      date: '2026-12-15',
      supplierCode: 'X'.repeat(50),
      productCode: 'Y'.repeat(50),
    });
    expect(id.length).toBeLessThanOrEqual(20);
  });
  it('is stable', () => {
    const i = { date: '2026-01-02T10:00:00Z', supplierCode: 'a', productCode: 'b' };
    expect(internalLotId(i)).toBe(internalLotId(i));
    expect(internalLotId(i)).toBe('20260102-A-B');
  });
  it('empty codes fall back', () => {
    expect(internalLotId({ date: '2026-01-02', supplierCode: '!!', productCode: '' })).toBe(
      '20260102-NA-NA',
    );
  });
  it('bad date throws', () => {
    expect(() => internalLotId({ date: 'nope', supplierCode: 'a', productCode: 'b' })).toThrow(
      RangeError,
    );
  });
});

describe('validateLine: invariant 9', () => {
  const packaged = { kind: 'packaged' } as const;
  it('valid packaged line', () => {
    const r = validateLine(ok, packaged);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });
  it('missing lot blocks', () => {
    expect(codes(validateLine({ ...ok, lotNumber: null }, packaged))).toEqual(['lot_required']);
    expect(codes(validateLine({ ...ok, lotNumber: '   ' }, packaged))).toEqual(['lot_required']);
  });
  it('missing expiry blocks', () => {
    expect(codes(validateLine({ ...ok, expiry: null }, packaged))).toEqual(['expiry_required']);
  });
  it('expiry without DLC/DDM kind blocks', () => {
    expect(codes(validateLine({ ...ok, expiryKind: 'none' }, packaged))).toEqual([
      'expiry_kind_required',
    ]);
    expect(codes(validateLine({ ...ok, expiryKind: null }, packaged))).toEqual([
      'expiry_kind_required',
    ]);
  });
  it('DDM is accepted', () => {
    expect(validateLine({ ...ok, expiryKind: 'DDM' }, packaged).errors).toEqual([]);
  });
  it('both missing yields both errors', () => {
    expect(codes(validateLine({ ...ok, lotNumber: '', expiry: null }, packaged))).toEqual([
      'lot_required',
      'expiry_required',
    ]);
  });
  it('prefilled from a GS1 scan passes', () => {
    const s = decodeScan('0109506000134352' + '17261231' + '10LOT');
    const r = validateLine({ ...ok, ...lineFromScan(s) }, packaged);
    expect(r.errors).toEqual([]);
  });
});

describe('validateLine: other rules', () => {
  it('produce without lot is not an error and wants an internal lot', () => {
    const r = validateLine(
      { ...ok, lotNumber: null, expiry: null, expiryKind: null },
      { kind: 'produce' },
    );
    expect(r.errors).toEqual([]);
    expect(r.needsInternalLot).toBe(true);
  });
  it('produce with lot needs no internal lot', () => {
    expect(validateLine(ok, { kind: 'produce' }).needsInternalLot).toBe(false);
  });
  it('bulk toBin requires bin', () => {
    expect(codes(validateLine({ ...ok, toBin: true }, { kind: 'bulk' }))).toEqual(['bin_required']);
    expect(validateLine({ ...ok, toBin: true, binId: 'b1' }, { kind: 'bulk' }).errors).toEqual([]);
    expect(validateLine({ ...ok, toBin: false }, { kind: 'bulk' }).errors).toEqual([]);
  });
  it('quantities must be positive integers', () => {
    expect(codes(validateLine({ ...ok, packCount: 0 }, { kind: 'produce' }))).toEqual([
      'quantity_not_positive',
    ]);
    expect(codes(validateLine({ ...ok, packCount: 1.5 }, { kind: 'produce' }))).toEqual([
      'quantity_not_positive',
    ]);
    expect(codes(validateLine({ ...ok, netWeightGrams: -1 }, { kind: 'produce' }))).toEqual([
      'quantity_not_positive',
    ]);
    expect(codes(validateLine({ ...ok, netUnits: 0 }, { kind: 'produce' }))).toEqual([
      'quantity_not_positive',
    ]);
  });
  it('price: zero ok, negative blocks', () => {
    expect(validateLine({ ...ok, priceMicros: 0 }, { kind: 'produce' }).errors).toEqual([]);
    expect(codes(validateLine({ ...ok, priceMicros: -1 }, { kind: 'produce' }))).toEqual([
      'price_negative',
    ]);
  });
  it('expiry before reception is a warning only', () => {
    const r = validateLine({ ...ok, expiry: '2026-12-01' }, { kind: 'packaged' });
    expect(r.errors).toEqual([]);
    expect(r.warnings.map((w) => w.code)).toEqual(['expiry_before_reception']);
  });
  it('expiry equal to reception is fine', () => {
    expect(validateLine({ ...ok, expiry: '2026-12-15' }, { kind: 'packaged' }).warnings).toEqual(
      [],
    );
  });
  it('malformed expiry blocks', () => {
    expect(codes(validateLine({ ...ok, expiry: '2026-02-30' }, { kind: 'packaged' }))).toEqual([
      'bad_expiry_date',
    ]);
    expect(codes(validateLine({ ...ok, expiry: '15/12/2026' }, { kind: 'packaged' }))).toEqual([
      'bad_expiry_date',
    ]);
  });
});
