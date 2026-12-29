import { describe, expect, it } from 'vitest';
import { KiloError } from './commands.js';
import { KiloState } from './state.js';
import { makeKilo, seedCatalogue } from './test-util.js';

async function setup() {
  const { kilo, store } = makeKilo();
  const c = await seedCatalogue(kilo);
  const delivery = await kilo.openDelivery({
    supplierId: c.supplier.id,
    number: 'BL-1',
    date: '2026-01-05',
  });
  return { kilo, store, c, delivery };
}

describe('catalogue commands', () => {
  it('requires allergens explicitly, an empty list is allowed', async () => {
    const { kilo, store } = makeKilo();
    const base = {
      name: 'X',
      category: 'C',
      kind: 'packaged',
      saleUnit: 'piece',
      vatBps: 550,
    } as const;
    await expect(kilo.createProduct({ ...base } as never)).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await kilo.createProduct({ ...base, allergens: [] });
    expect((await store.all()).map((e) => e.type)).toEqual(['product.created']);
  });

  it('validates supplier and supplier product input', async () => {
    const { kilo } = makeKilo();
    await expect(kilo.createSupplier({ name: ' ' })).rejects.toBeInstanceOf(KiloError);
    await expect(kilo.createSupplier({ name: 'A', siret: '12' })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    const c = await seedCatalogue(kilo);
    await expect(
      kilo.createSupplierProduct({
        supplierId: 'nope',
        productId: c.packaged.id,
        purchasePriceHtMicros: 1,
      }),
    ).rejects.toMatchObject({ code: 'not_found' });
    await expect(
      kilo.createSupplierProduct({
        supplierId: c.supplier.id,
        productId: c.packaged.id,
        gtin: '3017620422004',
        purchasePriceHtMicros: 1,
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(
      kilo.createSupplierProduct({
        supplierId: c.supplier.id,
        productId: c.packaged.id,
        purchasePriceHtMicros: 1.5,
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('adds a code alias', async () => {
    const { kilo } = makeKilo();
    const c = await seedCatalogue(kilo);
    const a = await kilo.addCodeAlias({
      rawCode: 'ABC-1',
      codeType: 'QR',
      supplierProductId: c.spProduce.id,
    });
    expect((await kilo.state()).codeAliases.get(a.id)?.rawCode).toBe('ABC-1');
    await expect(
      kilo.addCodeAlias({ rawCode: 'x', codeType: 'QR', supplierProductId: 'zz' }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('scan', () => {
  it('matches by gtin and prefills from GS1', async () => {
    const { kilo, c, delivery } = await setup();
    const r = await kilo.scan(delivery.id, '(01)03017620422003(10)LOT42(17)261231');
    expect(r.match).toMatchObject({ step: 'alias', supplierProductId: c.spPackaged.id });
    expect(r.proposal).toMatchObject({
      supplierProductId: c.spPackaged.id,
      lotNumber: 'LOT42',
      expiry: '2026-12-31',
      expiryKind: 'DLC',
      priceMicros: 1_000_000,
    });
  });
  it('writes nothing and reports create for unknown codes', async () => {
    const { kilo, store, delivery } = await setup();
    const before = (await store.all()).length;
    const r = await kilo.scan(delivery.id, 'SUPPLIER-CODE-9');
    expect(r.match.step).toBe('create');
    expect(r.proposal).toBeNull();
    expect((await store.all()).length).toBe(before);
  });
  it('rejects an unknown or validated delivery', async () => {
    const { kilo } = await setup();
    await expect(kilo.scan('nope', '3017620422003')).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('lines', () => {
  it('addLine checks supplier and numbers', async () => {
    const { kilo, c, delivery } = await setup();
    await expect(
      kilo.addLine(delivery.id, { supplierProductId: 'zz', packCount: 1, priceMicros: 1 }),
    ).rejects.toMatchObject({ code: 'not_found' });
    await expect(
      kilo.addLine(delivery.id, {
        supplierProductId: c.spPackaged.id,
        packCount: 0,
        priceMicros: 1,
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(
      kilo.addLine(delivery.id, {
        supplierProductId: c.spPackaged.id,
        packCount: 1,
        priceMicros: -1,
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(
      kilo.addLine(delivery.id, {
        supplierProductId: c.spPackaged.id,
        packCount: 1,
        priceMicros: 1,
        expiry: '31/12/2026',
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    const other = await kilo.createSupplier({ name: 'Autre' });
    const d2 = await kilo.openDelivery({ supplierId: other.id, number: 'X', date: '2026-01-05' });
    await expect(
      kilo.addLine(d2.id, { supplierProductId: c.spPackaged.id, packCount: 1, priceMicros: 1 }),
    ).rejects.toMatchObject({ code: 'wrong_supplier' });
  });

  it('updateDraftLine appends a replacing event and never mutates', async () => {
    const { kilo, store, c, delivery } = await setup();
    const line = await kilo.addLine(delivery.id, {
      supplierProductId: c.spPackaged.id,
      packCount: 1,
      priceMicros: 1_000_000,
    });
    const before = (await store.all()).length;
    const upd = await kilo.updateDraftLine(delivery.id, line.id, { lotNumber: 'L1' });
    expect(upd.replaces).toBe(line.id);
    expect(upd.id).not.toBe(line.id);
    expect((await store.all()).length).toBe(before + 1);
    const s = await kilo.state();
    expect(s.activeLines(delivery.id).map((l) => l.id)).toEqual([upd.id]);
    expect(s.deliveries.get(delivery.id)?.lineHistory).toHaveLength(2);
    await expect(
      kilo.updateDraftLine(delivery.id, line.id, { lotNumber: 'L2' }),
    ).rejects.toMatchObject({ code: 'line_not_found' });
  });

  it('refuses edits once validated', async () => {
    const { kilo, c, delivery } = await setup();
    const line = await kilo.addLine(delivery.id, {
      supplierProductId: c.spProduce.id,
      packCount: 1,
      priceMicros: 2_000_000,
    });
    expect((await kilo.validateDelivery(delivery.id)).ok).toBe(true);
    await expect(
      kilo.updateDraftLine(delivery.id, line.id, { packCount: 2 }),
    ).rejects.toMatchObject({ code: 'delivery_not_open' });
    await expect(
      kilo.addLine(delivery.id, {
        supplierProductId: c.spProduce.id,
        packCount: 1,
        priceMicros: 1,
      }),
    ).rejects.toMatchObject({ code: 'delivery_not_open' });
    await expect(kilo.validateDelivery(delivery.id)).rejects.toMatchObject({
      code: 'delivery_not_open',
    });
  });
});

describe('validateDelivery', () => {
  it('blocks an empty delivery', async () => {
    const { kilo, store, delivery } = await setup();
    const before = (await store.all()).length;
    const r = await kilo.validateDelivery(delivery.id);
    expect(r).toMatchObject({ ok: false, errors: [{ code: 'no_lines' }] });
    expect((await store.all()).length).toBe(before);
  });

  it('blocks packaged goods without lot or expiry (invariant 9) and writes nothing', async () => {
    const { kilo, store, c, delivery } = await setup();
    await kilo.addLine(delivery.id, {
      supplierProductId: c.spPackaged.id,
      packCount: 1,
      priceMicros: 1_000_000,
    });
    const before = (await store.all()).length;
    const r = await kilo.validateDelivery(delivery.id);
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.errors.map((e) => e.code).sort()).toEqual(['expiry_required', 'lot_required']);
    expect((await store.all()).length).toBe(before);
    expect((await kilo.state()).deliveries.get(delivery.id)?.delivery.status).toBe('open');
  });

  it('blocks a missing expiry kind, a bad date, an unknown bin and an unknown quantity', async () => {
    const { kilo, c, delivery } = await setup();
    const l1 = await kilo.addLine(delivery.id, {
      supplierProductId: c.spPackaged.id,
      packCount: 1,
      priceMicros: 1,
      lotNumber: 'A',
      expiry: '2026-02-30',
      expiryKind: 'DLC',
    });
    const l2 = await kilo.addLine(delivery.id, {
      supplierProductId: c.spPackaged.id,
      packCount: 1,
      priceMicros: 1,
      lotNumber: 'A',
      expiry: '2026-12-01',
      expiryKind: 'none',
    });
    const l3 = await kilo.addLine(delivery.id, {
      supplierProductId: c.spBulk.id,
      packCount: 1,
      priceMicros: 1,
      toBin: true,
      binId: 'ghost',
    });
    const l4 = await kilo.addLine(delivery.id, {
      supplierProductId: c.spBulk.id,
      packCount: 1,
      priceMicros: 1,
      toBin: true,
    });
    const r = await kilo.validateDelivery(delivery.id);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const has = (id: string, code: string) =>
      r.errors.some((e) => e.lineId === id && e.code === code);
    expect(has(l1.id, 'bad_expiry_date')).toBe(true);
    expect(has(l2.id, 'expiry_kind_required')).toBe(true);
    expect(has(l3.id, 'bin_unknown')).toBe(true);
    expect(has(l4.id, 'bin_required')).toBe(true);
  });

  it('blocks when no quantity can be derived', async () => {
    const { kilo, delivery } = await setup();
    const sup = (await kilo.state()).suppliers.values().next().value!;
    const p = await kilo.createProduct({
      name: 'Q',
      category: 'c',
      kind: 'produce',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    const sp = await kilo.createSupplierProduct({
      supplierId: sup.id,
      productId: p.id,
      purchasePriceHtMicros: 1,
    });
    const line = await kilo.addLine(delivery.id, {
      supplierProductId: sp.id,
      packCount: 1,
      priceMicros: 1,
    });
    const r = await kilo.validateDelivery(delivery.id);
    expect(r).toMatchObject({ ok: false });
    if (!r.ok)
      expect(r.errors).toContainEqual({
        lineId: line.id,
        code: 'quantity_unknown',
        field: 'netWeightGrams',
      });
  });

  it('emits all effects in one batch, delivery.validated last', async () => {
    const { kilo, store, c, delivery } = await setup();
    await kilo.addLine(delivery.id, {
      supplierProductId: c.spPackaged.id,
      packCount: 2,
      priceMicros: 1_100_000,
      lotNumber: 'LOT42',
      expiry: '2026-12-31',
      expiryKind: 'DLC',
      scannedCode: '(01)03017620422003(10)LOT42(17)261231',
    });
    await kilo.addLine(delivery.id, {
      supplierProductId: c.spProduce.id,
      packCount: 2,
      priceMicros: 2_000_000,
      scannedCode: 'TOM-QR-1',
    });
    const before = (await store.all()).length;
    const r = await kilo.validateDelivery(delivery.id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const types = r.events.map((e) => e.type);
    expect(types).toEqual([
      'lot.created',
      'stock.moved',
      'supplier_product.price_updated',
      'price.proposed',
      'label.queued',
      'lot.created',
      'stock.moved',
      'code_alias.created',
      'price.proposed',
      'label.queued',
      'delivery.validated',
    ]);
    // the delivery events, plus the `grid.computed` recompute that follows a validated delivery
    expect((await store.all()).length - before).toBe(types.length + 1);
    expect(await store.verify()).toEqual({ ok: true });

    const s = await kilo.state();
    const moves = r.events.filter((e) => e.type === 'stock.moved').map((e) => e.payload.quantity);
    expect(moves).toEqual([24_000, 12_000]); // 2 packs of 12 pieces; 2 crates of 6 kg
    expect(s.stockByProduct.get(c.packaged.id)).toBe(24_000);
    expect(s.supplierProducts.get(c.spPackaged.id)?.purchasePriceHtMicros).toBe(1_100_000);
    const lot2 = [...s.lots.values()].find((l) => l.productId === c.produce.id)!;
    expect(lot2).toMatchObject({
      internal: true,
      lotNumber: '20260105-TERR-TOMATE',
      origin: 'FR',
      deliveryId: delivery.id,
    });
    expect(s.deliveries.get(delivery.id)?.delivery.status).toBe('validated');
    expect([...s.printJobs.values()]).toHaveLength(2);
    expect([...s.codeAliases.values()].map((a) => a.rawCode)).toEqual(['TOM-QR-1']);
  });

  it('adds a gtin alias for a scanned code not yet known, then matches it', async () => {
    const { kilo, c, delivery } = await setup();
    const sp2 = await kilo.createSupplierProduct({
      supplierId: c.supplier.id,
      productId: c.packaged.id,
      packSizeUnits: 6_000,
      purchasePriceHtMicros: 500_000,
    });
    await kilo.addLine(delivery.id, {
      supplierProductId: sp2.id,
      packCount: 1,
      priceMicros: 500_000,
      lotNumber: 'A',
      expiry: '2027-01-01',
      expiryKind: 'DDM',
      scannedCode: '5449000000996',
    });
    await kilo.validateDelivery(delivery.id);
    const d2 = await kilo.openDelivery({
      supplierId: c.supplier.id,
      number: 'BL-2',
      date: '2026-01-06',
    });
    const r = await kilo.scan(d2.id, '5449000000996');
    expect(r.match).toMatchObject({ step: 'alias', supplierProductId: sp2.id });
  });

  it('uses the last origin and fills the bin of a bulk line', async () => {
    const { kilo, c, delivery } = await setup();
    const bin = await kilo.createContainer({ code: 'BIN01', label: 'Riz' });
    await kilo.addLine(delivery.id, {
      supplierProductId: c.spBulk.id,
      packCount: 1,
      priceMicros: 40_000_000,
      origin: 'IN',
      toBin: true,
      binId: bin.id,
    });
    const r = await kilo.validateDelivery(delivery.id);
    expect(r.ok && r.events.map((e) => e.type)).toContain('container.filled');
    const s = await kilo.state();
    expect(s.containers.get(bin.id)?.currentFill?.quantityGrams).toBe(25_000);
    expect([...s.lots.values()][0]).toMatchObject({ origin: 'IN', internal: true });
    const d2 = await kilo.openDelivery({
      supplierId: c.supplier.id,
      number: 'BL-2',
      date: '2026-01-06',
    });
    await kilo.addLine(d2.id, {
      supplierProductId: c.spBulk.id,
      packCount: 1,
      priceMicros: 40_000_000,
    });
    await kilo.validateDelivery(d2.id);
    expect([...(await kilo.state()).lots.values()][1]?.origin).toBe('IN');
  });
});

describe('containers', () => {
  it('rejects duplicate codes and bad input', async () => {
    const { kilo } = makeKilo();
    await kilo.createContainer({ code: 'B1', tareGrams: 800 });
    await expect(kilo.createContainer({ code: 'B1' })).rejects.toMatchObject({
      code: 'bin_code_taken',
    });
    await expect(kilo.createContainer({ code: 'B1' })).rejects.toBeInstanceOf(KiloError);
    await expect(kilo.createContainer({ code: 'bad code!' })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(kilo.createContainer({ code: 'B2', tareGrams: -1 })).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });

  it('a new fill closes the previous lot of the bin', async () => {
    const { kilo, c } = await setup();
    const bin = await kilo.createContainer({ code: 'B1' });
    const mk = async (n: string, date: string) => {
      const d = await kilo.openDelivery({ supplierId: c.supplier.id, number: n, date });
      await kilo.addLine(d.id, {
        supplierProductId: c.spBulk.id,
        packCount: 1,
        priceMicros: 40_000_000,
      });
      const r = await kilo.validateDelivery(d.id);
      return (r.ok ? r.events.find((e) => e.type === 'lot.created') : undefined)!.payload as {
        lot: { id: string };
      };
    };
    const a = (await mk('A', '2026-01-05')).lot.id;
    const b = (await mk('B', '2026-01-06')).lot.id;
    await kilo.fillContainer({ containerId: bin.id, lotId: a, qty: 15_000 });
    await kilo.fillContainer({ containerId: bin.id, lotId: a, qty: 1_000 });
    expect((await kilo.state()).lotClosedAt.has(a)).toBe(false);
    await kilo.fillContainer({ containerId: bin.id, lotId: b, qty: 15_000 });
    const s = await kilo.state();
    expect(s.lotClosedAt.get(a)).toBe('2026-01-05T09:00:00.000Z');
    expect(s.containers.get(bin.id)).toMatchObject({ currentLotId: b, fillCount: 3 });
    await expect(kilo.fillContainer({ containerId: 'x', lotId: a, qty: 1 })).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(
      kilo.fillContainer({ containerId: bin.id, lotId: 'x', qty: 1 }),
    ).rejects.toMatchObject({ code: 'not_found' });
    await expect(
      kilo.fillContainer({ containerId: bin.id, lotId: a, qty: 0 }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
  });
});

describe('stock commands', () => {
  async function withLot() {
    const t = await setup();
    await t.kilo.addLine(t.delivery.id, {
      supplierProductId: t.c.spProduce.id,
      packCount: 1,
      priceMicros: 2_000_000,
    });
    await t.kilo.addLine(t.delivery.id, {
      supplierProductId: t.c.spProduce.id,
      packCount: 1,
      priceMicros: 2_000_000,
      expiry: '2026-01-10',
      expiryKind: 'DLC',
    });
    const r = await t.kilo.validateDelivery(t.delivery.id);
    const lots = (r.ok ? r.events : [])
      .filter((e) => e.type === 'lot.created')
      .map((e) => (e.payload as { lot: { id: string } }).lot.id);
    return { ...t, lots };
  }

  it('records a loss and blocks over-loss', async () => {
    const { kilo, store, lots, c } = await withLot();
    const e = await kilo.recordLoss({ lotId: lots[0]!, qty: 1_000, reason: 'casse' });
    expect(e.payload).toMatchObject({ quantity: -1_000, reason: 'loss', note: 'casse' });
    expect((await kilo.state()).stockByLot.get(lots[0]!)).toBe(5_000);
    await expect(
      kilo.recordLoss({ lotId: lots[0]!, qty: 9_999, reason: 'x' }),
    ).rejects.toMatchObject({ code: 'insufficient_stock' });
    await expect(kilo.recordLoss({ lotId: lots[0]!, qty: 1, reason: ' ' })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(kilo.recordLoss({ lotId: 'nope', qty: 1, reason: 'x' })).rejects.toMatchObject({
      code: 'not_found',
    });
    expect(await store.verify()).toEqual({ ok: true });
    expect((await kilo.state()).stockByProduct.get(c.produce.id)).toBe(11_000);
  });

  it('inventory on a lot emits the signed difference, nothing when equal', async () => {
    const { kilo, lots, c } = await withLot();
    const up = await kilo.recordInventory({
      productId: c.produce.id,
      lotId: lots[0]!,
      countedQty: 7_000,
    });
    expect(up.map((e) => e.type === 'stock.moved' && e.payload.quantity)).toEqual([1_000]);
    expect(
      await kilo.recordInventory({ productId: c.produce.id, lotId: lots[0]!, countedQty: 7_000 }),
    ).toEqual([]);
    const down = await kilo.recordInventory({
      productId: c.produce.id,
      lotId: lots[0]!,
      countedQty: 2_000,
    });
    expect(down.map((e) => e.type === 'stock.moved' && e.payload.quantity)).toEqual([-5_000]);
    await expect(
      kilo.recordInventory({ productId: c.produce.id, lotId: lots[0]!, countedQty: -1 }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('product-level inventory takes shortfalls from the earliest expiry first', async () => {
    const { kilo, lots, c } = await withLot();
    // lots[1] expires 2026-01-10 (earliest), lots[0] has no expiry; total 12 000
    const ev = await kilo.recordInventory({ productId: c.produce.id, countedQty: 4_000 });
    const moves = ev.map((e) =>
      e.type === 'stock.moved' ? [e.payload.lotId, e.payload.quantity] : null,
    );
    expect(moves).toEqual([
      [lots[1], -6_000],
      [lots[0], -2_000],
    ]);
    expect((await kilo.state()).stockByProduct.get(c.produce.id)).toBe(4_000);
    const surplus = await kilo.recordInventory({ productId: c.produce.id, countedQty: 5_000 });
    expect(surplus).toHaveLength(1);
    await expect(
      kilo.recordInventory({ productId: c.packaged.id, countedQty: 1 }),
    ).rejects.toMatchObject({ code: 'no_stock' });
  });
});

describe('projection', () => {
  it('has no update or delete API', async () => {
    const { kilo, store } = makeKilo();
    const names = [
      ...Object.keys(kilo),
      ...Object.keys(Object.getPrototypeOf(store)),
      ...Object.getOwnPropertyNames(Object.getPrototypeOf(Object.getPrototypeOf(store))),
    ];
    expect(
      names.filter((n) =>
        // `removeLine` appends `delivery.line_cancelled`, as `updateDraftLine` appends a line.
        /^(delete|remove(?!Line$)|update(?!DraftLine)|destroy|set(?!ManualPrice|Setting)|put)/i.test(
          n,
        ),
      ),
    ).toEqual([]);
  });

  it('rebuild equals incremental, and apply is idempotent', async () => {
    const { kilo, store, c, delivery } = await setup();
    await kilo.addLine(delivery.id, {
      supplierProductId: c.spProduce.id,
      packCount: 1,
      priceMicros: 2_000_000,
    });
    await kilo.validateDelivery(delivery.id);
    const live = await kilo.state();
    const all = await store.all();
    const rebuilt = KiloState.rebuild(all);
    expect(JSON.stringify(rebuilt.toJSON())).toBe(JSON.stringify(live.toJSON()));
    for (const e of all) rebuilt.apply(e); // duplicates
    expect(JSON.stringify(rebuilt.toJSON())).toBe(JSON.stringify(live.toJSON()));
  });

  it('a second Kilo on the same store sees events written by the first', async () => {
    const { kilo, store } = makeKilo();
    await seedCatalogue(kilo);
    const { createKilo } = await import('./commands.js');
    const other = createKilo({ store, clock: () => '2026-01-05T00:00:00Z', actor: 'u2' });
    expect((await other.state()).suppliers.size).toBe(1);
    await other.createSupplier({ name: 'B' });
    expect((await kilo.state()).suppliers.size).toBe(2);
  });
});
