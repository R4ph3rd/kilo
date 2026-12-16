import { describe, expect, it } from 'vitest';
import { decodeScan, WEIGHT_LAYOUT } from '../receiving/decode.js';
import { priceLine } from '../pos/line.js';
import { SimulatedLabelPrinter } from '../devices/label-printer.js';
import type { Lot, PriceSnapshot, Product } from '../types/entities.js';
import {
  buildRepackLabel,
  buildShelfLabel,
  buildWeighedLabel,
  DEFAULT_TEMPLATES,
  ean13CheckDigit,
  encodeEmbeddedEan13,
  validateTemplate,
  type LabelTemplateConfig,
} from './index.js';

const product: Product = {
  id: 'p1',
  name: 'Amandes',
  category: 'fruits secs',
  kind: 'bulk',
  saleUnit: 'kg',
  vatBps: 550 as Product['vatBps'],
  allergens: ['fruits à coque'],
  defaultOrigin: 'Espagne',
  dlcKind: 'DDM',
  itemCode: '123',
};
const snapshot: PriceSnapshot = {
  id: 's1',
  productId: 'p1',
  costMicros: 9_000_000 as never,
  priceTtcMicros: 15_950_000 as never,
  unitPriceMicros: 15_950_000 as never,
  at: '2026-01-01T00:00:00Z',
  origin: 'Espagne',
};
const lot: Lot = {
  id: 'l1',
  productId: 'p1',
  supplierProductId: 'sp1',
  lotNumber: 'L42',
  internal: false,
  expiry: '2027-03-01',
  expiryKind: 'DDM',
  origin: null,
  receivedAt: '2026-01-01',
  deliveryId: null,
};

describe('EAN-13', () => {
  it('check digit (known EAN 4006381333931)', () => {
    expect(ean13CheckDigit('400638133393')).toBe('1');
  });
  it('encodes price and decodes back', () => {
    const r = encodeEmbeddedEan13({ itemCode: '123', value: 2_390_000 });
    if (!r.ok) throw new Error(r.error);
    expect(r.value).toHaveLength(13);
    const d = decodeScan(r.value);
    expect(d.errors).toEqual([]);
    expect(d.embedded).toEqual({ type: 'price', itemCode: '00123', value: 2_390_000 });
  });
  it('encodes weight unchanged', () => {
    const r = encodeEmbeddedEan13({ itemCode: '77', value: 1234, layout: WEIGHT_LAYOUT });
    if (!r.ok) throw new Error(r.error);
    const d = decodeScan(r.value, { weighedLayout: WEIGHT_LAYOUT });
    expect(d.embedded).toEqual({ type: 'weight', itemCode: '00077', value: 1234 });
  });
  it('rejects bad input', () => {
    expect(encodeEmbeddedEan13({ itemCode: 'ab', value: 1 })).toEqual({
      ok: false,
      error: 'invalid_item_code',
    });
    expect(encodeEmbeddedEan13({ itemCode: '1', value: 10_000_000_000 })).toEqual({
      ok: false,
      error: 'value_overflow',
    });
    expect(encodeEmbeddedEan13({ itemCode: '1', value: 5_000 })).toEqual({
      ok: false,
      error: 'price_not_whole_cents',
    });
    expect(encodeEmbeddedEan13({ itemCode: '1', value: 1, layout: { pattern: 'xx' } })).toEqual({
      ok: false,
      error: 'invalid_layout',
    });
  });
});

describe('templates', () => {
  it('defaults are valid', () => {
    for (const t of Object.values(DEFAULT_TEMPLATES))
      expect(validateTemplate(t, { hasBin: true })).toEqual([]);
  });
  it('bounds the logo at 64 KiB', () => {
    const t = { ...DEFAULT_TEMPLATES.weighed };
    expect(validateTemplate({ ...t, logo: 'x'.repeat(65_536) })).toEqual([]);
    expect(validateTemplate({ ...t, logo: 'x'.repeat(65_537) })).toEqual([
      { code: 'logo_too_large' },
    ]);
  });
  it('refuses hiding mandatory fields and lists them', () => {
    const t: LabelTemplateConfig = { ...DEFAULT_TEMPLATES.weighed, fields: ['name', 'netWeight'] };
    expect(validateTemplate(t)).toEqual([
      {
        code: 'missing_mandatory_fields',
        missing: ['pricePerKg', 'priceToPay', 'expiry', 'lot', 'ean13'],
      },
    ]);
  });
  it('shelf needs bin QR only when a bin is given', () => {
    const t: LabelTemplateConfig = {
      ...DEFAULT_TEMPLATES.shelf,
      fields: ['name', 'origin', 'allergens', 'unitPrice'],
    };
    expect(validateTemplate(t)).toEqual([]);
    expect(validateTemplate(t, { hasBin: true })).toEqual([
      { code: 'missing_mandatory_fields', missing: ['binQr'] },
    ]);
  });
  it('repack without allergens or ingredients is refused', () => {
    const t: LabelTemplateConfig = {
      ...DEFAULT_TEMPLATES.repack,
      fields: DEFAULT_TEMPLATES.repack.fields.filter(
        (f) => f !== 'allergens' && f !== 'ingredients',
      ),
    };
    expect(validateTemplate(t)).toEqual([
      { code: 'missing_mandatory_fields', missing: ['ingredients', 'allergens'] },
    ]);
  });
  it('rejects bad paper and font scale', () => {
    const t = {
      ...DEFAULT_TEMPLATES.shelf,
      paper: { widthMm: 0, heightMm: 10 },
      fontScalePermille: 1.5,
    };
    expect(validateTemplate(t).map((e) => e.code)).toEqual(['invalid_paper', 'invalid_font_scale']);
  });
});

describe('builders', () => {
  it('shelf label uses the snapshot and bin QR', () => {
    const r = buildShelfLabel({ snapshot, product, binCode: 'B-7' });
    expect(r.ok && r.value).toMatchObject({
      kind: 'shelf',
      priceSnapshotId: 's1',
      unitPriceMicros: 15_950_000,
      origin: 'Espagne',
      binQr: 'kilo:bin:B-7',
      allergens: ['fruits à coque'],
    });
    expect(buildShelfLabel({ snapshot, product, binCode: 'bad code' })).toEqual({
      ok: false,
      error: 'invalid_bin_code',
    });
  });
  it('never uses another product snapshot', () => {
    expect(buildShelfLabel({ snapshot: { ...snapshot, productId: 'x' }, product })).toEqual({
      ok: false,
      error: 'snapshot_product_mismatch',
    });
  });
  it('weighed: weight unchanged, price matches the till rule, EAN round-trips', () => {
    const r = buildWeighedLabel({ snapshot, product, lot, netGrams: 347 });
    if (!r.ok) throw new Error(r.error);
    const till = priceLine({
      kind: 'label_weight',
      productId: 'p1',
      grams: 347,
      pricePerKgMicros: 15_950_000,
      vatBps: 550,
    });
    if (!till.ok) throw new Error('till');
    expect(r.value.netGrams).toBe(347);
    expect(r.value.priceToPayMicros).toBe(till.value.totalMicros);
    expect(r.value.priceToPayMicros).toBe(5_530_000); // 347 * 15.95 / 1000 = 5.53465 -> 5.53
    const d = decodeScan(r.value.ean13 as string);
    expect(d.embedded).toEqual({ type: 'price', itemCode: '00123', value: 5_530_000 });
    expect(r.value.expiry).toEqual({ date: '2027-03-01', kind: 'DDM' });
  });
  it('weighed rounds half up to the cent', () => {
    // 1 g at 5.00/kg = 0.005 -> 0.01
    const r = buildWeighedLabel({
      snapshot: { ...snapshot, unitPriceMicros: 5_000_000 as never },
      product,
      lot,
      netGrams: 1,
    });
    expect(r.ok && r.value.priceToPayMicros).toBe(10_000);
  });
  it('weighed errors', () => {
    expect(buildWeighedLabel({ snapshot, product, lot, netGrams: 0 })).toEqual({
      ok: false,
      error: 'invalid_weight',
    });
    expect(
      buildWeighedLabel({ snapshot, product, lot: { ...lot, expiry: null }, netGrams: 10 }),
    ).toEqual({ ok: false, error: 'missing_expiry' });
    expect(
      buildWeighedLabel({
        snapshot,
        product: { ...product, itemCode: undefined },
        lot,
        netGrams: 10,
      }),
    ).toEqual({ ok: false, error: 'missing_item_code' });
    expect(
      buildWeighedLabel({
        snapshot,
        product: { ...product, saleUnit: 'piece' },
        lot,
        netGrams: 10,
      }),
    ).toEqual({ ok: false, error: 'not_weighed_product' });
    expect(
      buildWeighedLabel({ snapshot, product, lot: { ...lot, productId: 'z' }, netGrams: 10 }),
    ).toEqual({ ok: false, error: 'lot_product_mismatch' });
  });
  it('weighed with a weight layout embeds grams', () => {
    const r = buildWeighedLabel({ snapshot, product, lot, netGrams: 347, layout: WEIGHT_LAYOUT });
    const d = decodeScan((r.ok && r.value.ean13) as string, { weighedLayout: WEIGHT_LAYOUT });
    expect(d.embedded).toEqual({ type: 'weight', itemCode: '00123', value: 347 });
  });
  it('repack carries ingredients and allergens, no EAN', () => {
    const r = buildRepackLabel({
      snapshot,
      product,
      lot,
      netGrams: 500,
      ingredients: 'Amandes 100%',
    });
    expect(r.ok && r.value).toMatchObject({
      kind: 'repack',
      ingredients: 'Amandes 100%',
      netGrams: 500,
      ean13: null,
      priceToPayMicros: 7_980_000,
    });
    expect(buildRepackLabel({ snapshot, product, lot, netGrams: 500, ingredients: ' ' })).toEqual({
      ok: false,
      error: 'missing_ingredients',
    });
  });
});

describe('SimulatedLabelPrinter', () => {
  const doc = (() => {
    const r = buildShelfLabel({ snapshot, product, binCode: 'B1' });
    if (!r.ok) throw new Error();
    return r.value;
  })();
  it('records printed labels', async () => {
    const p = new SimulatedLabelPrinter();
    const res = await p.print(DEFAULT_TEMPLATES.shelf, [doc, doc]);
    expect(res.map((x) => x.status)).toEqual(['printed', 'printed']);
    expect(p.printed).toHaveLength(2);
  });
  it('reports unavailable and invalid', async () => {
    const p = new SimulatedLabelPrinter();
    p.available = false;
    expect((await p.print(DEFAULT_TEMPLATES.shelf, [doc]))[0]?.status).toBe('unavailable');
    p.available = true;
    expect((await p.print(DEFAULT_TEMPLATES.weighed, [doc]))[0]?.status).toBe('invalid');
    const bad = { ...DEFAULT_TEMPLATES.shelf, fields: ['name' as const] };
    expect((await p.print(bad, [doc]))[0]?.status).toBe('invalid');
    expect(p.printed).toHaveLength(0);
  });
});
