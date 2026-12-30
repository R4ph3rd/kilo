import { describe, expect, it } from 'vitest';
import type { CreateProductInput, LineInput } from './commands.js';
import { makeKilo } from './test-util.js';

const G14 = '04006381333931';
const GS = '\x1d';
const CODE = 'CAGETTE-7';

const product = (over: Partial<CreateProductInput> = {}): CreateProductInput => ({
  name: 'Courgettes',
  category: 'legumes',
  kind: 'produce',
  saleUnit: 'kg',
  vatBps: 550,
  allergens: [],
  ...over,
});

/** A produce with no origin anywhere, one reference and its supplier QR, one open delivery. */
async function setup(over: Partial<CreateProductInput> = {}, code = CODE) {
  const { kilo } = makeKilo();
  const supplier = await kilo.createSupplier({ name: 'S1' });
  const p = await kilo.createProduct(product(over));
  const reference = () =>
    kilo.createSupplierProduct({
      supplierId: supplier.id,
      productId: p.id,
      packSizeGrams: 5_000,
      purchasePriceHtMicros: 2_000_000,
    });
  const sp = await reference();
  if (code) await kilo.addCodeAlias({ rawCode: code, codeType: 'QR', supplierProductId: sp.id });
  const open = () =>
    kilo.openDelivery({ supplierId: supplier.id, number: 'BL', date: '2026-01-05' });
  const d = await open();
  const add = (input: Partial<LineInput> = {}, deliveryId = d.id) =>
    kilo.addLine(deliveryId, {
      supplierProductId: sp.id,
      packCount: 1,
      priceMicros: 2_000_000,
      origin: 'France',
      ...input,
    });
  return { kilo, d, sp, add, open, reference };
}

describe('the origin typed on a line of the open delivery', () => {
  it('completes the next scan of the same goods, one more pack', async () => {
    const { kilo, d, add } = await setup();
    expect((await kilo.scan(d.id, CODE)).missing).toEqual(['origin']);
    await add();
    expect(await kilo.scan(d.id, CODE)).toMatchObject({ complete: true, missing: [] });
  });

  it('counts for the same lot and expiry read from the code', async () => {
    const { kilo, d, add } = await setup({}, '');
    const raw = `]C101${G14}10A${GS}17270101`;
    await kilo.linkCode({
      raw,
      supplierId: d.supplierId,
      productId: (await kilo.state()).supplierProducts.values().next().value!.productId,
    });
    await add({ lotNumber: 'A', expiry: '2027-01-01', expiryKind: 'DLC' });
    expect(await kilo.scan(d.id, raw)).toMatchObject({ complete: true, missing: [] });
    for (const other of [
      `]C101${G14}10B${GS}17270101`,
      `]C101${G14}10A${GS}17270102`,
      `]C101${G14}17270101`,
      `]C101${G14}10A`,
    ]) {
      expect((await kilo.scan(d.id, other)).missing).toEqual(['origin']);
    }
  });

  it('does not count from another reference or another delivery', async () => {
    const { kilo, d, add, open, reference } = await setup();
    const second = await reference();
    await add({ supplierProductId: second.id });
    const other = await open();
    await add({}, other.id);
    expect((await kilo.scan(d.id, CODE)).missing).toEqual(['origin']);
  });

  it('does not count once the line is cancelled', async () => {
    const { kilo, d, add } = await setup();
    const line = await add();
    await kilo.removeLine({ deliveryId: d.id, lineId: line.id });
    expect((await kilo.scan(d.id, CODE)).missing).toEqual(['origin']);
  });

  it('follows the line that replaces an edited one', async () => {
    const { kilo, d, add } = await setup();
    const line = await add();
    const moved = await kilo.updateDraftLine(d.id, line.id, { lotNumber: 'Z' });
    expect((await kilo.scan(d.id, CODE)).missing).toEqual(['origin']);
    await kilo.updateDraftLine(d.id, moved.id, { lotNumber: null, origin: null });
    expect((await kilo.scan(d.id, CODE)).missing).toEqual(['origin']);
  });

  it('is not used when the matching lines disagree or one has none', async () => {
    for (const origin of ['Espagne', null]) {
      const { kilo, d, add } = await setup();
      await add();
      await add({ origin });
      expect(await kilo.scan(d.id, CODE)).toMatchObject({ complete: false, missing: ['origin'] });
    }
    const agreeing = await setup();
    await agreeing.add();
    await agreeing.add();
    expect((await agreeing.kilo.scan(agreeing.d.id, CODE)).complete).toBe(true);
  });

  it('leaves lot and date of a packaged product required (invariant 9)', async () => {
    const { kilo, d, add } = await setup({ kind: 'packaged' });
    await add({ lotNumber: 'A', expiry: '2027-01-01', expiryKind: 'DLC' });
    const scan = await kilo.scan(d.id, CODE);
    expect(scan.complete).toBe(false);
    expect(scan.missing).toEqual(expect.arrayContaining(['lotNumber', 'expiry']));
  });

  it('leaves a suggestion to be confirmed', async () => {
    const { kilo, d, add } = await setup({}, '2000000000015');
    await add();
    const scan = await kilo.scan(d.id, '2000000000022');
    expect(scan.match).toMatchObject({ requiresConfirmation: true });
    expect(scan).toMatchObject({ complete: false, missing: [] });
  });
});
