import { describe, expect, it } from 'vitest';
import { decodeScan } from './decode.js';
import { matchScan, type MatchContext } from './match.js';
import { matchingRate } from './matching-rate.js';

const G14 = '09506000134352';
const EAN13 = '4006381333931';
const GTIN_E13 = '0' + EAN13;

const ctx = (over: Partial<MatchContext> = {}): MatchContext => ({
  supplierId: 'S1',
  aliases: [],
  supplierProducts: [],
  products: [{ id: 'P1' }, { id: 'P2' }],
  ...over,
});

describe('cascade', () => {
  it('step 1: exact raw alias', () => {
    const c = ctx({
      aliases: [{ code: 'ACME-77', supplierProductId: 'SP1', supplierId: 'S1' }],
      supplierProducts: [{ id: 'SP1', supplierId: 'S1', productId: 'P1', gtin: null }],
    });
    expect(matchScan(decodeScan('ACME-77'), c)).toEqual({
      step: 'alias',
      supplierProductId: 'SP1',
      productId: 'P1',
      via: 'code',
    });
  });
  it('step 1: alias of another supplier is ignored', () => {
    const c = ctx({ aliases: [{ code: 'ACME-77', supplierProductId: 'SP1', supplierId: 'S2' }] });
    expect(matchScan(decodeScan('ACME-77'), c).step).toBe('create');
  });
  it('step 1: GTIN alias (13-digit form)', () => {
    const c = ctx({
      aliases: [{ code: EAN13, supplierProductId: 'SP1', supplierId: 'S1' }],
      supplierProducts: [{ id: 'SP1', supplierId: 'S1', productId: 'P1', gtin: null }],
    });
    expect(matchScan(decodeScan(EAN13), c)).toMatchObject({
      step: 'alias',
      supplierProductId: 'SP1',
      via: 'code',
    });
  });
  it('step 1: GTIN alias in 14-digit form', () => {
    const c = ctx({ aliases: [{ code: GTIN_E13, supplierProductId: 'SP1', supplierId: 'S1' }] });
    expect(matchScan(decodeScan(EAN13), c)).toMatchObject({
      step: 'alias',
      supplierProductId: 'SP1',
    });
  });
  it('step 1: own supplier product with that GTIN', () => {
    const c = ctx({
      supplierProducts: [{ id: 'SP1', supplierId: 'S1', productId: 'P1', gtin: EAN13 }],
    });
    expect(matchScan(decodeScan(EAN13), c)).toMatchObject({
      step: 'alias',
      supplierProductId: 'SP1',
    });
  });
  it('step 1: GS1 scan resolves through its GTIN', () => {
    const c = ctx({
      supplierProducts: [{ id: 'SP1', supplierId: 'S1', productId: 'P1', gtin: G14 }],
    });
    expect(matchScan(decodeScan(`01${G14}10LOT`), c)).toMatchObject({
      step: 'alias',
      supplierProductId: 'SP1',
    });
  });
  it('step 2: other supplier has the GTIN', () => {
    const c = ctx({
      supplierProducts: [{ id: 'SPX', supplierId: 'S2', productId: 'P2', gtin: EAN13 }],
    });
    expect(matchScan(decodeScan(EAN13), c)).toEqual({
      step: 'gtin-other-supplier',
      gtin: GTIN_E13,
      productId: 'P2',
      sourceSupplierProductIds: ['SPX'],
      requiresConfirmation: true,
    });
  });
  it('step 2 skipped when product not in catalogue, falls to lookup', () => {
    const c = ctx({
      supplierProducts: [{ id: 'SPX', supplierId: 'S2', productId: 'GONE', gtin: EAN13 }],
    });
    expect(matchScan(decodeScan(EAN13), c)).toEqual({ step: 'lookup', gtin: GTIN_E13 });
  });
  it('step 3: lookup', () => {
    expect(matchScan(decodeScan(EAN13), ctx())).toEqual({ step: 'lookup', gtin: GTIN_E13 });
  });
  it('step 4: create for proprietary code', () => {
    expect(matchScan(decodeScan('XYZ-1'), ctx())).toEqual({ step: 'create', code: 'XYZ-1' });
  });
  it('step 4: create for QR', () => {
    expect(matchScan(decodeScan(']Q3hello'), ctx())).toEqual({ step: 'create', code: ']Q3hello' });
  });
  it('step 1 beats step 2', () => {
    const c = ctx({
      supplierProducts: [
        { id: 'SP1', supplierId: 'S1', productId: 'P1', gtin: EAN13 },
        { id: 'SPX', supplierId: 'S2', productId: 'P2', gtin: EAN13 },
      ],
    });
    expect(matchScan(decodeScan(EAN13), c).step).toBe('alias');
  });
  it('invalid scan is rejected, not created', () => {
    expect(matchScan(decodeScan('4006381333932'), ctx())).toMatchObject({ step: 'rejected' });
  });
  it('invalid scan with exact alias still matches', () => {
    const c = ctx({
      aliases: [{ code: '4006381333932', supplierProductId: 'SP1', supplierId: 'S1' }],
    });
    expect(matchScan(decodeScan('4006381333932'), c).step).toBe('alias');
  });
  it('bin QR', () => {
    expect(matchScan(decodeScan('KILO-BIN:b1'), ctx())).toEqual({ step: 'bin', binId: 'b1' });
  });
  it('weighed label falls to create', () => {
    expect(matchScan(decodeScan('2123450007990'.slice(0, 12) + '0'), ctx()).step).toMatch(
      /create|rejected/,
    );
  });
});

describe('pack size', () => {
  const sps = [
    { id: 'SP5', supplierId: 'S1', productId: 'P1', gtin: G14, packSizeGrams: 5000 },
    { id: 'SP25', supplierId: 'S1', productId: 'P1', gtin: G14, packSizeGrams: 25000 },
  ];
  it('choose-pack without weight', () => {
    const r = matchScan(decodeScan(`01${G14}10L`), ctx({ supplierProducts: sps }));
    expect(r.step).toBe('choose-pack');
    if (r.step === 'choose-pack') expect(r.options.map((o) => o.id)).toEqual(['SP5', 'SP25']);
  });
  it('weight picks the pack', () => {
    const r = matchScan(decodeScan(`01${G14}3103005000`), ctx({ supplierProducts: sps }));
    expect(r).toMatchObject({ step: 'alias', supplierProductId: 'SP5', via: 'pack-weight' });
    const r2 = matchScan(decodeScan(`01${G14}3102002500`), ctx({ supplierProducts: sps }));
    expect(r2).toMatchObject({ supplierProductId: 'SP25' });
  });
  it('weight matching no pack gives choose-pack', () => {
    expect(matchScan(decodeScan(`01${G14}3103001000`), ctx({ supplierProducts: sps })).step).toBe(
      'choose-pack',
    );
  });
  it('other supplier packs do not count', () => {
    const more = [
      ...sps,
      { id: 'SPX', supplierId: 'S2', productId: 'P1', gtin: G14, packSizeGrams: 1000 },
    ];
    const r = matchScan(decodeScan(`01${G14}10L`), ctx({ supplierProducts: more }));
    if (r.step === 'choose-pack') expect(r.options).toHaveLength(2);
    else throw new Error('expected choose-pack');
  });
  it('duplicate packs of same size stay ambiguous', () => {
    const dup = [sps[0]!, { ...sps[0]!, id: 'SP5b' }];
    expect(matchScan(decodeScan(`01${G14}3103005000`), ctx({ supplierProducts: dup })).step).toBe(
      'choose-pack',
    );
  });
});

describe('matching rate', () => {
  it('counts alias as automatic and reports both', () => {
    const r = matchingRate([
      { step: 'alias', supplierProductId: 'a', via: 'code' },
      { step: 'alias', supplierProductId: 'b', via: 'gtin' },
      {
        step: 'gtin-other-supplier',
        gtin: G14,
        productId: 'p',
        sourceSupplierProductIds: [],
        requiresConfirmation: true,
      },
      { step: 'create', code: 'x' },
    ]);
    expect(r).toEqual({
      total: 4,
      automatic: 2,
      assisted: 3,
      automaticBps: 5000,
      assistedBps: 7500,
    });
  });
  it('empty is zero', () => {
    expect(matchingRate([])).toEqual({
      total: 0,
      automatic: 0,
      assisted: 0,
      automaticBps: 0,
      assistedBps: 0,
    });
  });
  it('rounds half up', () => {
    const a = { step: 'alias', supplierProductId: 'a', via: 'code' } as const;
    const c = { step: 'create', code: 'x' } as const;
    expect(matchingRate([a, c, c]).automaticBps).toBe(3333);
    expect(matchingRate([a, a, c]).automaticBps).toBe(6667);
  });
});
