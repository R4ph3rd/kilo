import { describe, expect, it } from 'vitest';
import { claimBefore, codeIdentity, weighedKeyOf } from './codes.js';
import { decodeScan } from './decode.js';
import { matchingRate } from './matching-rate.js';
import { matchScan, type MatchContext, type MatchSupplierProduct } from './match.js';

const at = (s: number, eventId = `e${s}`) => ({
  at: `2026-01-01T00:00:0${s}.000Z`,
  eventId,
});
const sp = (id: string, productId: string, over: Partial<MatchSupplierProduct> = {}) => ({
  id,
  supplierId: 'S1',
  productId,
  gtin: null,
  ...over,
});
const ctx = (over: Partial<MatchContext> = {}): MatchContext => ({
  supplierId: 'S1',
  aliases: [],
  supplierProducts: [],
  products: ['P1', 'P2', 'P3'].map((id) => ({ id, saleUnit: 'kg' as const })),
  ...over,
});
const alias = (code: string, supplierProductId: string, claim = at(1)) => ({
  code,
  supplierProductId,
  supplierId: 'S1',
  claim,
});

const CODES = ['2000000000015', '2000000000022', '2000000000039'];
const FOURTH = '2000000000046';

describe('claims and identities', () => {
  it('orders by time then event id', () => {
    expect(claimBefore(at(1), at(2))).toBe(true);
    expect(claimBefore(at(2), at(1))).toBe(false);
    expect(claimBefore(at(1, 'a'), at(1, 'b'))).toBe(true);
    expect(claimBefore({ at: '2026-01-01T00:00:00Z', eventId: 'b' }, at(0, 'a'))).toBe(false);
  });
  it('gives old raw forms the identity of a scan', () => {
    expect(codeIdentity('4006381333931')).toBe('04006381333931');
    expect(codeIdentity('04006381333931')).toBe('04006381333931');
    expect(codeIdentity('02000000000015')).toBe('2000000000015');
    expect(codeIdentity('(01)04006381333931(10)L1')).toBe('04006381333931');
    expect(codeIdentity('10LOT')).toBe('10LOT');
    expect(weighedKeyOf('2000000000015')).toBe('2000000000008');
    expect(weighedKeyOf('ACME')).toBeUndefined();
  });
});

describe('in-store codes', () => {
  const three = ctx({
    supplierProducts: [sp('A', 'P1'), sp('B', 'P2'), sp('C', 'P3')],
    aliases: CODES.map((c, i) => alias(c, ['A', 'B', 'C'][i]!)),
  });

  it('matches each of three codes to its own product', () => {
    expect(CODES.map((c) => matchScan(decodeScan(c), three))).toEqual(
      ['A', 'B', 'C'].map((id, i) => ({
        step: 'alias',
        supplierProductId: id,
        productId: `P${i + 1}`,
        via: 'code',
      })),
    );
  });
  it('offers a choice when the item part fits several products', () => {
    const r = matchScan(decodeScan(FOURTH), three);
    expect(r).toMatchObject({ step: 'choose-pack', via: 'weighed', requiresConfirmation: true });
    if (r.step === 'choose-pack') expect(r.options.map((o) => o.id)).toEqual(['A', 'B', 'C']);
  });
  it('suggests the only product sold by weight, never as certain', () => {
    const c = ctx({
      supplierProducts: [sp('A', 'P1', { gtin: CODES[0]! })],
    });
    const r = matchScan(decodeScan(FOURTH), c);
    expect(r).toEqual({
      step: 'alias',
      supplierProductId: 'A',
      productId: 'P1',
      via: 'weighed',
      requiresConfirmation: true,
    });
    expect(matchingRate([r])).toMatchObject({ automatic: 0, assisted: 1 });
  });
  it('never suggests a product sold by the piece', () => {
    const c = ctx({
      products: [{ id: 'P1', saleUnit: 'piece' }],
      supplierProducts: [sp('A', 'P1')],
      aliases: [alias(CODES[0]!, 'A')],
    });
    expect(matchScan(decodeScan(FOURTH), c).step).toBe('create');
  });
});

describe('supplier code', () => {
  const c = ctx({
    supplierProducts: [
      sp('A', 'P1', { supplierCode: 'TOM-1' }),
      sp('B', 'P2', { supplierCode: 'REF9' }),
      sp('X', 'P3', { supplierCode: 'ELSE', supplierId: 'S2' }),
    ],
  });
  it('matches the raw text and AI 240', () => {
    expect(matchScan(decodeScan('TOM-1'), c)).toMatchObject({
      step: 'alias',
      supplierProductId: 'A',
      via: 'supplier-code',
    });
    expect(matchScan(decodeScan('(240)REF9'), c)).toMatchObject({ supplierProductId: 'B' });
    expect(matchScan(decodeScan('ELSE'), c).step).toBe('create');
  });
  it('asks when several references carry the code', () => {
    const two = ctx({
      supplierProducts: [
        sp('B', 'P2', { supplierCode: 'R' }),
        sp('A', 'P1', { supplierCode: 'R' }),
      ],
    });
    expect(matchScan(decodeScan('R'), two)).toMatchObject({
      step: 'choose-pack',
      via: 'supplier-code',
    });
  });
  it('comes after an alias', () => {
    const both = ctx({ ...c, aliases: [alias('TOM-1', 'B')] });
    expect(matchScan(decodeScan('TOM-1'), both)).toMatchObject({ supplierProductId: 'B' });
  });
});

describe('two claims on one code', () => {
  const sps = [sp('A', 'P1'), sp('B', 'P2')];
  const claims = [alias('QR-X', 'A', at(2)), alias('QR-X', 'B', at(1))];

  it('gives the same winner whatever the order, and asks', () => {
    for (const aliases of [claims, [...claims].reverse()]) {
      expect(matchScan(decodeScan('QR-X'), ctx({ supplierProducts: sps, aliases }))).toMatchObject({
        step: 'alias',
        supplierProductId: 'B',
        requiresConfirmation: true,
      });
    }
  });
  it('collapses identical references, keeps two pack sizes', () => {
    const twins = ctx({
      supplierProducts: [
        sp('A', 'P1', { gtin: '4006381333931', claim: at(2) }),
        sp('B', 'P1', { gtin: '4006381333931', claim: at(1) }),
      ],
    });
    expect(matchScan(decodeScan('4006381333931'), twins)).toMatchObject({
      step: 'alias',
      supplierProductId: 'B',
    });
    const packs = ctx({
      supplierProducts: [
        sp('A', 'P1', { gtin: '4006381333931', claim: at(1), packSizeGrams: 1000 }),
        sp('B', 'P1', { gtin: '4006381333931', claim: at(2), packSizeGrams: 5000 }),
      ],
    });
    expect(matchScan(decodeScan('4006381333931'), packs).step).toBe('choose-pack');
  });
});

describe('a code stored by an earlier version', () => {
  it.each(['10245', '10LOT42', '17261231'])('%s still matches as stored', (code) => {
    const aliases = [{ supplierId: 'S1', supplierProductId: 'A', code }];
    const sps = [sp('A', 'P1')];
    const r = matchScan(decodeScan(code), ctx({ supplierProducts: sps, aliases }));
    expect(r).toMatchObject({ step: 'alias', supplierProductId: 'A', via: 'code' });
  });
});
