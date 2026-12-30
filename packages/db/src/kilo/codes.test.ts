import { validateEventShape, type KiloEvent } from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo, type CreateProductInput, type Kilo } from './commands.js';
import type { KiloState } from './state.js';
import { makeKilo } from './test-util.js';

const EAN = '4006381333931';
const G14 = '04006381333931';
const IN_STORE = ['2000000000015', '2000000000022', '2000000000039'];

const product = (name: string, over: Partial<CreateProductInput> = {}): CreateProductInput => ({
  name,
  category: 'c',
  kind: 'produce',
  saleUnit: 'kg',
  vatBps: 550,
  allergens: [],
  // Produce without an origin is never complete on scan (K-RCV-015).
  defaultOrigin: 'France',
  ...over,
});
const reference = { packSizeGrams: 5_000, purchasePriceHtMicros: 2_000_000 };

async function setup() {
  const { kilo, store } = makeKilo();
  const supplier = await kilo.createSupplier({ name: 'S1' });
  const other = await kilo.createSupplier({ name: 'S2' });
  return { kilo, store, supplier, other };
}

const open = (kilo: Kilo, supplierId: string, number = 'BL') =>
  kilo.openDelivery({ supplierId, number, date: '2026-01-05' });

async function receive(kilo: Kilo, supplierId: string, raw: string) {
  const d = await open(kilo, supplierId);
  const scan = await kilo.scan(d.id, raw);
  const p = scan.proposal!;
  await kilo.addLine(d.id, {
    supplierProductId: p.supplierProductId!,
    packCount: 1,
    priceMicros: p.priceMicros!,
    scannedCode: raw,
  });
  const r = await kilo.validateDelivery(d.id);
  expect(r.ok).toBe(true);
  return scan;
}

describe('a scanned code is recognised at the next receipt', () => {
  it.each([
    ['in-store code', '2000000000015', '2000000000015'],
    ['supplier QR', 'https://maison.example/lot/é?x=1', 'https://maison.example/lot/é?x=1'],
    ['long QR', 'Q'.repeat(512), 'Q'.repeat(512)],
    [
      'Digital Link',
      `https://a.example/01/${G14}/10/L1`,
      `https://a.example/01/${G14}/10/L2?17=271231`,
    ],
    ['GS1 with AI 240', '(240)REF-7(10)L1', '(240)REF-7(10)L2'],
  ])('%s: stock added to one product', async (_name, first, second) => {
    const { kilo, store, supplier } = await setup();
    const p = await kilo.createProduct(product('Pommes'));
    const sp = await kilo.createSupplierProduct({
      supplierId: supplier.id,
      productId: p.id,
      ...reference,
    });
    const d = await open(kilo, supplier.id);
    await kilo.addLine(d.id, {
      supplierProductId: sp.id,
      packCount: 1,
      priceMicros: 2_000_000,
      scannedCode: first,
    });
    expect((await kilo.validateDelivery(d.id)).ok).toBe(true);
    const scan = await receive(kilo, supplier.id, second);
    expect(scan.match).toMatchObject({ step: 'alias', supplierProductId: sp.id });
    expect(scan.rememberable).toBe(true);
    const s = await kilo.state();
    expect([...s.products.keys()]).toEqual([p.id]);
    expect(s.stockByProduct.get(p.id)).toBe(10_000);
    expect([...s.codeAliases.values()]).toHaveLength(1);
    for (const e of await store.all()) expect(validateEventShape(e)).toBeUndefined();
  });

  it('remembers a bare code that only begins like a GS1 field, with no lot', async () => {
    const { kilo, supplier } = await setup();
    const p = await kilo.createProduct(product('Lentilles'));
    const sp = await kilo.createSupplierProduct({
      supplierId: supplier.id,
      productId: p.id,
      ...reference,
    });
    const d = await open(kilo, supplier.id);
    const first = await kilo.scan(d.id, '10245');
    expect(first.match).toEqual({ step: 'create', code: '10245' });
    expect(first.decoded.lot).toBeUndefined();
    expect(first.rememberable).toBe(true);
    await kilo.linkCode({ raw: '10245', supplierId: supplier.id, productId: p.id });
    const again = await kilo.scan(d.id, '10245');
    expect(again.match).toMatchObject({ step: 'alias', supplierProductId: sp.id });
    expect(again.proposal).toMatchObject({ lotNumber: null, expiry: null });
    expect([...(await kilo.state()).codeAliases.values()].map((a) => a.rawCode)).toEqual(['10245']);
  });

  it('accepts a 512 character key through addCodeAlias', async () => {
    const { kilo, supplier } = await setup();
    const p = await kilo.createProduct(product('P'));
    const sp = await kilo.createSupplierProduct({
      supplierId: supplier.id,
      productId: p.id,
      ...reference,
    });
    const add = (rawCode: string) =>
      kilo.addCodeAlias({ rawCode, codeType: 'QR', supplierProductId: sp.id });
    expect((await add('x'.repeat(512))).rawCode).toHaveLength(512);
    await expect(add('x'.repeat(513))).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(add(']C110LOT42')).rejects.toMatchObject({ code: 'code_not_rememberable' });
  });
});

describe('createFromScan and linkCode', () => {
  it('keeps three in-store codes on three products', async () => {
    const { kilo, supplier } = await setup();
    const made = [];
    for (const [i, raw] of IN_STORE.entries())
      made.push(
        await kilo.createFromScan({
          raw,
          supplierId: supplier.id,
          product: product(`P${i}`),
          reference,
        }),
      );
    const d = await open(kilo, supplier.id);
    for (const [i, raw] of IN_STORE.entries()) {
      const r = await kilo.scan(d.id, raw);
      expect(r.match).toMatchObject({ step: 'alias', productId: made[i]!.product.id });
      expect(r.match).not.toHaveProperty('requiresConfirmation');
    }
    const fourth = await kilo.scan(d.id, '2000000000046');
    expect(fourth.match).toMatchObject({ step: 'choose-pack', via: 'weighed' });
    expect(fourth).toMatchObject({ complete: false, missing: ['product'], proposal: null });
  });

  it('suggests a single weighed product, never as complete', async () => {
    const { kilo, supplier } = await setup();
    await kilo.createFromScan({
      raw: IN_STORE[0]!,
      supplierId: supplier.id,
      product: product('P'),
      reference,
    });
    const d = await open(kilo, supplier.id);
    const r = await kilo.scan(d.id, IN_STORE[1]!);
    expect(r.match).toMatchObject({ step: 'alias', via: 'weighed', requiresConfirmation: true });
    expect(r).toMatchObject({ complete: false, missing: [] });
  });

  it('writes product, reference and alias in one append', async () => {
    const { kilo, store, supplier } = await setup();
    let batches = 0;
    store.subscribe(() => batches++);
    const r = await kilo.createFromScan({
      raw: 'QR-NEW',
      supplierId: supplier.id,
      product: product('P'),
      reference,
    });
    expect(batches).toBe(1);
    expect(r.alias?.rawCode).toBe('QR-NEW');
    expect((await store.all()).slice(-3).map((e) => e.type)).toEqual([
      'product.created',
      'supplier_product.created',
      'code_alias.created',
    ]);
  });

  it('uses the scanned GTIN for the reference and writes no redundant alias', async () => {
    const { kilo, supplier } = await setup();
    const r = await kilo.createFromScan({
      raw: EAN,
      supplierId: supplier.id,
      product: product('P'),
      reference,
    });
    expect(r.supplierProduct.gtin).toBe(G14);
    expect(r.alias).toBeNull();
  });

  it('writes nothing when the input is invalid', async () => {
    const { kilo, store, supplier } = await setup();
    const before = (await store.all()).length;
    for (const raw of ['KILO-BIN:b1', '4006381333932', ''])
      await expect(
        kilo.createFromScan({ raw, supplierId: supplier.id, product: product('P'), reference }),
      ).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(
      kilo.createFromScan({
        raw: 'QR',
        supplierId: supplier.id,
        product: product('P'),
        reference: { purchasePriceHtMicros: -1 },
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    expect((await store.all()).length).toBe(before);
  });

  it('links an unknown code, once', async () => {
    const { kilo, store, supplier } = await setup();
    const p = await kilo.createProduct(product('P'));
    const link = () =>
      kilo.linkCode({
        raw: 'QR-1',
        supplierId: supplier.id,
        productId: p.id,
        newReference: reference,
      });
    const first = await link();
    expect(first.alias?.supplierProductId).toBe(first.supplierProduct.id);
    const before = (await store.all()).length;
    const again = await kilo.linkCode({ raw: 'QR-1', supplierId: supplier.id, productId: p.id });
    expect(again).toMatchObject({ alias: null, supplierProduct: { id: first.supplierProduct.id } });
    expect((await store.all()).length).toBe(before);
  });

  it('never remembers a lot-only code, but still creates the product', async () => {
    const { kilo, supplier } = await setup();
    const r = await kilo.createFromScan({
      raw: ']C110LOT42',
      supplierId: supplier.id,
      product: product('P'),
      reference,
    });
    expect(r).toMatchObject({ alias: null, rememberable: false });
    const d = await open(kilo, supplier.id);
    expect(await kilo.scan(d.id, ']C110LOT42')).toMatchObject({
      rememberable: false,
      complete: false,
    });
    expect([...(await kilo.state()).codeAliases.values()]).toHaveLength(0);
  });

  it('refuses a code of another product of the supplier, naming it', async () => {
    const { kilo, supplier, other } = await setup();
    const a = await kilo.createFromScan({
      raw: EAN,
      supplierId: supplier.id,
      product: product('Alpha'),
      reference,
    });
    await kilo.createFromScan({
      raw: 'QR-A',
      supplierId: supplier.id,
      product: product('Beta'),
      reference,
    });
    const b = await kilo.createProduct(product('Gamma'));
    const taken = {
      code: 'code_taken',
      data: { ownerProductId: a.product.id, ownerProductName: 'Alpha' },
    };
    await expect(
      kilo.createSupplierProduct({
        supplierId: supplier.id,
        productId: b.id,
        gtin: EAN,
        ...reference,
      }),
    ).rejects.toMatchObject(taken);
    await expect(
      kilo.linkCode({
        raw: EAN,
        supplierId: supplier.id,
        productId: b.id,
        newReference: {
          ...reference,
        },
      }),
    ).rejects.toMatchObject(taken);
    await expect(
      kilo.createFromScan({
        raw: 'QR-A',
        supplierId: supplier.id,
        product: product('D'),
        reference,
      }),
    ).rejects.toMatchObject({ code: 'code_taken', data: { ownerProductName: 'Beta' } });
    // Legitimate: the same GTIN at another supplier, and another pack size of the same product.
    await kilo.createSupplierProduct({
      supplierId: other.id,
      productId: a.product.id,
      gtin: EAN,
      ...reference,
    });
    await kilo.createSupplierProduct({
      supplierId: supplier.id,
      productId: a.product.id,
      gtin: EAN,
      packSizeGrams: 10_000,
      purchasePriceHtMicros: 1,
    });
    const d = await open(kilo, supplier.id);
    expect((await kilo.scan(d.id, EAN)).match.step).toBe('choose-pack');
    expect(await kilo.queries.duplicateCodes()).toEqual([]);
  });

  it('does not steal a code at validation, and says so', async () => {
    const { kilo, supplier } = await setup();
    const a = await kilo.createFromScan({
      raw: 'QR-A',
      supplierId: supplier.id,
      product: product('A'),
      reference,
    });
    const b = await kilo.createFromScan({
      raw: 'QR-B',
      supplierId: supplier.id,
      product: product('B'),
      reference,
    });
    const d = await open(kilo, supplier.id);
    const line = await kilo.addLine(d.id, {
      supplierProductId: b.supplierProduct.id,
      packCount: 1,
      priceMicros: 2_000_000,
      scannedCode: 'QR-A',
    });
    const r = await kilo.validateDelivery(d.id);
    expect(r.ok && r.codesNotRemembered).toEqual([
      { lineId: line.id, code: 'QR-A', ownerProductId: a.product.id },
    ]);
  });
});

describe('complete and missing', () => {
  it('asks for lot and date of a packaged product, then is complete and flags the price', async () => {
    const { kilo, supplier } = await setup();
    await kilo.createFromScan({
      raw: EAN,
      supplierId: supplier.id,
      product: product('P', { kind: 'packaged', saleUnit: 'piece' }),
      reference: { packSizeUnits: 12_000, purchasePriceHtMicros: 1_000_000 },
    });
    const d = await open(kilo, supplier.id);
    expect(await kilo.scan(d.id, EAN)).toMatchObject({
      complete: false,
      missing: ['lotNumber', 'expiry'],
      proposal: { priceFromLastReceipt: false },
    });
    const full = `01${G14}17271231` + '10LOT9';
    expect(await kilo.scan(d.id, full)).toMatchObject({ complete: true, missing: [] });
    await kilo.addLine(d.id, {
      supplierProductId: (await kilo.scan(d.id, full)).proposal!.supplierProductId!,
      packCount: 1,
      priceMicros: 1_000_000,
      lotNumber: 'LOT9',
      expiry: '2027-12-31',
      expiryKind: 'DLC',
    });
    expect((await kilo.validateDelivery(d.id)).ok).toBe(true);
    const d2 = await open(kilo, supplier.id, 'BL-2');
    expect(await kilo.scan(d2.id, full)).toMatchObject({
      proposal: { priceFromLastReceipt: true },
    });
  });

  it('asks for quantity and price when unknown', async () => {
    const { kilo, supplier } = await setup();
    await kilo.createFromScan({
      raw: 'QR',
      supplierId: supplier.id,
      product: product('P'),
      reference: { purchasePriceHtMicros: 0 },
    });
    const d = await open(kilo, supplier.id);
    expect(await kilo.scan(d.id, 'QR')).toMatchObject({
      complete: false,
      missing: ['quantity', 'priceMicros'],
    });
  });
});

function device(id: string, startSecond: number) {
  let n = 0;
  let t = startSecond;
  const store = new MemoryEventStore({
    storeId: 'S',
    deviceId: id,
    now: () => new Date(Date.UTC(2026, 0, 1, 8, 0, t++)).toISOString(),
    newId: () => `${id}-ev${++n}`,
  });
  let k = 0;
  const kilo = createKilo({
    store,
    clock: () => '2026-01-05T09:00:00.000Z',
    actor: 'u1',
    role: 'manager',
    deviceId: id,
    newId: () => `${id}-id${++k}`,
  });
  return { kilo, store };
}

/** The code map as the till builds it (apps/desktop features/pos/model.ts). */
function tillCodes(s: KiloState): Record<string, string> {
  const codes: Record<string, string> = {};
  for (const sp of s.supplierProducts.values())
    if (sp.gtin) codes[sp.gtin.padStart(14, '0')] = sp.productId;
  for (const a of s.codeAliases.values()) {
    const sp = s.supplierProducts.get(a.supplierProductId);
    if (sp) codes[a.rawCode] = sp.productId;
  }
  return codes;
}

describe('two offline devices', () => {
  const GTIN_B = '3017620422003';

  /** Each device makes its own product for the same QR, GTIN, mixed code and item code. */
  async function offline() {
    const base = device('A', 0);
    const supplier = await base.kilo.createSupplier({ name: 'S1' });
    const shared = await base.store.all();
    const b = device('B', 100);
    await b.store.importRemote(shared);
    const work = async (kilo: Kilo, tag: string, itemCode: string) => {
      const make = (raw: string, name: string, over: Partial<CreateProductInput> = {}) =>
        kilo.createFromScan({
          raw,
          supplierId: supplier.id,
          product: product(`${tag}-${name}`, over),
          reference,
        });
      const qr = await make('QR-SAME', 'qr', { itemCode });
      const gtin = await make(EAN, 'gtin');
      return { qr, gtin };
    };
    // B works later: A's events are earlier, so A must win everywhere.
    const onA = await work(base.kilo, 'A', '77');
    const onB = await work(b.kilo, 'B', '77');
    // Mixed: A holds a GTIN on a reference, B links the same GTIN as an alias to another product.
    const refA = await base.kilo.createFromScan({
      raw: GTIN_B,
      supplierId: supplier.id,
      product: product('A-mix'),
      reference,
    });
    const pB = await b.kilo.createProduct(product('B-mix'));
    const spB = await b.kilo.createSupplierProduct({
      supplierId: supplier.id,
      productId: pB.id,
      ...reference,
    });
    await b.kilo.addCodeAlias({ rawCode: GTIN_B, codeType: 'EAN-13', supplierProductId: spB.id });
    return {
      supplier,
      onA,
      onB,
      refA,
      a: await base.store.all(),
      b: await b.store.all(),
    };
  }

  async function view(events: KiloEvent[][], supplierId: string) {
    const c = device('C', 1000);
    for (const batch of events) await c.store.importRemote(batch);
    const state = await c.kilo.state();
    const duplicates = await c.kilo.queries.duplicateCodes();
    const till = tillCodes(state);
    const itemOwner = state.productByItemCode.get('77');
    const d = await open(c.kilo, supplierId);
    const matches = [];
    for (const raw of ['QR-SAME', EAN, GTIN_B]) {
      const r = await c.kilo.scan(d.id, raw);
      expect(r.complete).toBe(false);
      matches.push(r.match);
    }
    expect(state.invalidEvents).toEqual([]);
    return { duplicates, till, itemOwner, matches };
  }

  it('resolve to the same winner in every arrival order', async () => {
    const { supplier, onA, onB, refA, a, b } = await offline();
    const views = [
      await view([a, b], supplier.id),
      await view([b, a], supplier.id),
      await view([[...b].reverse(), [...a].reverse()], supplier.id),
      await view([b, a, b], supplier.id),
    ];
    for (const v of views) expect(v).toEqual(views[0]);
    const v = views[0]!;
    expect(v.itemOwner).toBe(onA.qr.product.id);
    expect(v.matches.map((m) => (m.step === 'alias' ? m.productId : m.step))).toEqual([
      onA.qr.product.id,
      onA.gtin.product.id,
      refA.product.id,
    ]);
    expect(v.till['QR-SAME']).toBe(onA.qr.product.id);
    expect(v.till[G14]).toBe(onA.gtin.product.id);
    expect(v.till['0' + GTIN_B]).toBe(refA.product.id);
    expect(v.duplicates.map((d) => [d.kind, d.code, d.winner.productId])).toEqual([
      ['code', '0' + GTIN_B, refA.product.id],
      ['code', G14, onA.gtin.product.id],
      ['code', 'QR-SAME', onA.qr.product.id],
      ['item_code', '77', onA.qr.product.id],
    ]);
    expect(v.duplicates[2]!.others).toEqual([
      { productId: onB.qr.product.id, supplierProductId: onB.qr.supplierProduct.id },
    ]);
  });

  it('keeps every event: nothing is rewritten or removed', async () => {
    const { supplier, a, b } = await offline();
    const c = device('C', 1000);
    await c.store.importRemote(b);
    await c.store.importRemote(a);
    await c.kilo.state();
    const ids = new Set((await c.store.all()).map((e) => e.id));
    expect(ids.size).toBe(new Set([...a, ...b].map((e) => e.id)).size);
    expect(await c.store.verify()).toEqual({ ok: true });
    expect(supplier.id).toBeDefined();
  });
});
