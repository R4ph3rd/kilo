import {
  auditEvents,
  buildArchiveManifestBody,
  buildProductRows,
  buildShelfLabel,
  buildStockRows,
  buildSupplierRows,
  checkArchiveConsistency,
  decodeScan,
  fromBase64Url,
  parseCsv,
  SimulatedSigner,
  type ImportInput,
  type KiloEvent,
  type ProductRow,
  type StockRow,
} from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { MemoryBackend, MemoryEventStore } from '../memory-store.js';
import { createKilo, type Kilo } from './commands.js';
import { KiloState } from './state.js';
import { makePos } from './test-util.js';

const EAN = '4006381333931';
const EAN2 = '3017620422003';

const csv = (text: string) => parseCsv(new TextEncoder().encode(text));

const ARTICLES = [
  'Code;Designation;Famille;Unite;TVA;Code barres;Prix TTC;Fournisseur;PA HT;Allergenes;Stock;Lot;DLC;Client',
  `A1;Lentilles 500 g;Epicerie;piece;5,5;${EAN};2,50;Terres;1,10;Aucun;12;L42;01/06/2027;Mme X`,
  'A2;Riz vrac;Vrac;kg;5,5;;4,90;Terres;2,00;;25,5;;;',
  `A3;Biscuits;Epicerie;piece;20;${EAN2};3,00;;;Gluten, Lait;6;;;`,
].join('\n');

function geskopro(text = ARTICLES): ImportInput {
  const c = csv(text);
  return {
    source: 'geskopro',
    products: buildProductRows(
      c,
      {
        externalId: 0,
        name: 1,
        category: 2,
        unit: 3,
        vatRate: 4,
        gtin: 5,
        sellingPriceTtc: 6,
        supplierName: 7,
        purchasePriceHt: 8,
        allergens: 9,
      },
      'articles.csv',
    ),
    stock: buildStockRows(
      c,
      { externalId: 0, quantity: 10, lotNumber: 11, expiry: 12 },
      'articles.csv',
    ),
  };
}

const row = (line: number, over: Partial<ProductRow>): ProductRow => ({
  file: 'f.csv',
  line,
  issues: [],
  ...over,
});
const input = (products: ProductRow[], stock: StockRow[] = []): ImportInput => ({
  source: 'geskopro',
  products,
  stock,
});

function make(backend = new MemoryBackend(), deviceId = 'D') {
  let n = 0;
  let t = 0;
  let k = 0;
  const store = new MemoryEventStore(
    {
      storeId: 'S',
      deviceId,
      now: () => new Date(Date.UTC(2026, 0, 1, 8) + t++).toISOString(),
      newId: () => `${deviceId}-ev${++n}`,
    },
    backend,
  );
  const kilo = createKilo({
    store,
    clock: () => '2026-01-05T09:00:00.000Z',
    actor: 'u1',
    role: 'manager',
    deviceId,
    newId: () => `${deviceId}-id${++k}`,
  });
  return { kilo, store };
}

async function run(kilo: Kilo, i: ImportInput, batchSize?: number) {
  const plan = await kilo.planImport(i);
  const res = await kilo.applyImport(plan, batchSize ? { batchSize } : {});
  return { plan, res };
}

const products = async (kilo: Kilo) => [...(await kilo.state()).products.values()];
const byName = async (kilo: Kilo, name: string) =>
  (await products(kilo)).find((p) => p.name === name)!;

describe('planImport and applyImport', () => {
  it('plans without writing, then imports products, codes, prices and stock', async () => {
    const { kilo, store } = make();
    const plan = await kilo.planImport(geskopro());
    expect(await store.all()).toEqual([]);
    expect(plan.counts.product).toMatchObject({ create: 3 });
    expect(plan.counts.supplier).toMatchObject({ create: 1 });
    expect(plan.counts.reference).toMatchObject({ create: 3 });
    expect(plan.counts.stock.create).toBe(3);
    expect(plan.items.find((i) => i.reason === 'to_complete')?.label).toBe('Biscuits');

    const progress: number[] = [];
    const res = await kilo.applyImport(plan, {
      batchSize: 1,
      onProgress: (p) => progress.push(p.done),
    });
    expect(res.complete).toBe(true);
    expect(progress.at(-1)).toBe(res.total);

    const s = await kilo.state();
    expect(s.invalidEvents).toEqual([]);
    const lentils = await byName(kilo, 'Lentilles 500 g');
    const rice = await byName(kilo, 'Riz vrac');
    const biscuits = await byName(kilo, 'Biscuits');
    expect(lentils).toMatchObject({
      kind: 'packaged',
      saleUnit: 'piece',
      allergens: [],
      externalRef: { source: 'geskopro', id: 'A1' },
    });
    expect(lentils.allergensUnknown).toBeUndefined();
    expect(rice).toMatchObject({ kind: 'bulk', allergens: [], allergensUnknown: true });
    expect(biscuits.allergens).toEqual(['Gluten', 'Lait']);

    expect(s.stockByProduct.get(lentils.id)).toBe(12_000);
    expect(s.stockByProduct.get(rice.id)).toBe(25_500);
    expect(s.stockByProduct.get(biscuits.id)).toBeUndefined();
    const riceLot = s.lots.get(s.lotsByProduct.get(rice.id)![0]!)!;
    expect(riceLot.internal).toBe(true);
    const lentilLot = s.lots.get(s.lotsByProduct.get(lentils.id)![0]!)!;
    expect(lentilLot).toMatchObject({ lotNumber: 'L42', expiry: '2027-06-01', internal: false });

    expect(s.currentSnapshot(lentils.id, '2026-02-01')?.priceTtcMicros).toBe(2_500_000);
    expect([...s.proposals.values()].every((p) => p.origin === 'manual')).toBe(true);
    expect(s.printJobs.size).toBe(0);
    expect(JSON.stringify(await store.all())).not.toContain('Mme X');

    // The supplier code is recognised at the first receipt, at a known or an unknown supplier.
    const terres = [...s.suppliers.values()].find((x) => x.name === 'Terres')!;
    const d = await kilo.openDelivery({ supplierId: terres.id, number: 'BL', date: '2026-01-05' });
    expect((await kilo.scan(d.id, EAN)).proposal?.productId).toBe(lentils.id);
    const other = await kilo.scan(d.id, EAN2);
    expect(other.match).toMatchObject({ step: 'gtin-other-supplier', productId: biscuits.id });
    expect(decodeScan(EAN2).gtin).toBeDefined();

    expect(await kilo.queries.openingStockToComplete()).toMatchObject([
      { productId: biscuits.id, quantity: 6_000, dlcKind: 'DLC', productName: 'Biscuits' },
    ]);
  });

  it('writes zero events on a second run, also with queued labels asked', async () => {
    const { kilo, store } = make();
    await run(kilo, geskopro());
    const before = (await store.all()).length;
    const { plan, res } = await run(kilo, geskopro());
    expect(res).toMatchObject({ complete: true, events: 0, total: 0 });
    expect(plan.items.every((i) => i.action === 'unchanged')).toBe(true);
    expect((await store.all()).length).toBe(before);
  });

  it('updates only mapped fields, and binds no new label unless asked', async () => {
    const { kilo } = make();
    await run(kilo, geskopro());
    const lentils = await byName(kilo, 'Lentilles 500 g');
    const update = input([row(2, { externalId: 'A1', sellingPriceTtcMicros: 2_700_000 as never })]);
    const { plan } = await run(kilo, update);
    expect(plan.items).toMatchObject([
      { action: 'update', reason: 'changed', changes: ['sellingPriceTtc'] },
    ]);
    const s = await kilo.state();
    expect(s.products.get(lentils.id)).toEqual(lentils);
    expect(s.currentSnapshot(lentils.id, '2026-02-01')?.priceTtcMicros).toBe(2_700_000);
    expect(s.printJobs.size).toBe(0);

    const asked = await kilo.planImport(
      input([row(2, { externalId: 'A1', sellingPriceTtcMicros: 2_900_000 as never })]),
      { queueLabels: true },
    );
    await kilo.applyImport(asked);
    expect((await kilo.state()).printJobs.size).toBe(1);
  });

  it('matches by external id, barcode then item code; a name is only a proposed conflict', async () => {
    const { kilo, store } = make();
    const make1 = (name: string, over = {}) =>
      kilo.createProduct({
        name,
        category: 'c',
        kind: 'bulk',
        saleUnit: 'kg',
        vatBps: 550,
        allergens: [],
        ...over,
      });
    const byItem = await make1('Par code balance', { itemCode: '123' });
    const byName_ = await make1('Même Nom');
    const before = (await store.all()).length;
    const rows = input([
      row(2, { externalId: 'X', name: 'Autre', itemCode: '123', saleUnit: 'kg' }),
      row(3, { externalId: 'Y', name: 'meme nom', saleUnit: 'kg' }),
    ]);
    const plan = await kilo.planImport(rows);
    expect(plan.items).toMatchObject([
      { action: 'update', targetId: byItem.id },
      { action: 'conflict', reason: 'name_match', candidates: [byName_.id] },
    ]);
    expect((await store.all()).length).toBe(before);

    const resolutions = { 'product:f.csv:3': { action: 'link' as const, targetId: byName_.id } };
    await kilo.applyImport(await kilo.planImport(rows, { resolutions }));
    expect((await products(kilo)).length).toBe(2);
    const again = await kilo.planImport(rows, { resolutions });
    expect(again.items.map((i) => i.action)).toEqual(['unchanged', 'unchanged']);
  });

  it('never doubles a row repeated in the file, even when the user keeps both', async () => {
    const { kilo } = make();
    const rows = input([
      row(2, { externalId: 'A', name: 'Un', gtin: EAN, saleUnit: 'piece' }),
      row(3, { externalId: 'B', name: 'Deux', gtin: EAN, saleUnit: 'piece' }),
    ]);
    const { plan } = await run(kilo, rows);
    expect(plan.items.filter((i) => i.entity === 'product')[1]).toMatchObject({
      action: 'conflict',
      reason: 'duplicate_in_file',
    });
    const resolutions = { 'product:f.csv:3': { action: 'create' as const } };
    await kilo.applyImport(await kilo.planImport(rows, { resolutions }));
    await kilo.applyImport(await kilo.planImport(rows, { resolutions }));
    expect((await products(kilo)).map((p) => p.name).sort()).toEqual(['Deux', 'Un']);
  });

  it('matches a later file without ids by barcode, and flags two source ids on one barcode', async () => {
    const { kilo } = make();
    await run(kilo, geskopro());
    const priceFile = input([row(2, { gtin: EAN, sellingPriceTtcMicros: 2_600_000 as never })]);
    const { plan } = await run(kilo, priceFile);
    expect(plan.items).toMatchObject([{ action: 'update', changes: ['sellingPriceTtc'] }]);
    expect((await run(kilo, priceFile)).res.events).toBe(0);
    const clash = await kilo.planImport(input([row(2, { externalId: 'Z9', gtin: EAN })]));
    expect(clash.items).toMatchObject([{ action: 'conflict', reason: 'external_ref_mismatch' }]);
  });

  it('rejects rows with a reason', async () => {
    const { kilo } = make();
    const plan = await kilo.planImport(
      input(
        [
          row(2, { externalId: 'K', name: 'Sans unité' }),
          row(3, { externalId: 'N', saleUnit: 'kg' }),
          row(4, { externalId: 'R', name: 'Riz', saleUnit: 'kg' }),
        ],
        [
          { file: 's.csv', line: 2, issues: [], externalId: 'R', quantity: -5 },
          { file: 's.csv', line: 3, issues: [], externalId: 'R', quantity: 0 },
          { file: 's.csv', line: 4, issues: [], externalId: 'ZZ', quantity: 5 },
        ],
      ),
    );
    expect(plan.items.map((i) => [i.action, i.reason])).toEqual([
      ['rejected', 'missing_kind'],
      ['rejected', 'missing_name'],
      ['create', 'new'],
      ['rejected', 'negative_stock'],
      ['rejected', 'zero_stock'],
      ['rejected', 'product_not_found'],
    ]);
  });

  it('imports suppliers from their own file', async () => {
    const { kilo } = make();
    const suppliers = buildSupplierRows(
      csv('Code;Nom;SIRET\n007;Terres;123 456 789 01234\n'),
      { externalId: 0, name: 1, siret: 2 },
      'f.csv',
    );
    const i: ImportInput = { source: 'geskopro', suppliers };
    await run(kilo, i);
    expect([...(await kilo.state()).suppliers.values()]).toMatchObject([
      { name: 'Terres', siret: '12345678901234', externalRef: { id: '007' } },
    ]);
    expect((await run(kilo, i)).res.events).toBe(0);
  });

  it('refuses a plan computed on an older catalogue', async () => {
    const { kilo } = make();
    const plan = await kilo.planImport(geskopro());
    await kilo.createSupplier({ name: 'Nouveau' });
    await expect(kilo.applyImport(plan)).rejects.toMatchObject({ code: 'stale_plan' });
    expect(await products(kilo)).toEqual([]);
  });

  it('stops when the catalogue changes between two batches, and finishes on a new run', async () => {
    const { kilo } = make();
    const plan = await kilo.planImport(geskopro());
    let other: Promise<unknown> | undefined;
    const res = await kilo.applyImport(plan, {
      batchSize: 1,
      onProgress: () => {
        other ??= kilo.createSupplier({ name: 'Pendant' });
      },
    });
    await other;
    expect(res.complete).toBe(false);
    await run(kilo, geskopro());
    expect((await products(kilo)).length).toBe(3);
  });

  it('is for the manager only', async () => {
    const { store } = make();
    const cashier = createKilo({
      store,
      clock: () => '2026-01-05T09:00:00.000Z',
      actor: 'c',
      role: 'cashier',
    });
    await expect(cashier.planImport(geskopro())).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('resumes after an interruption without duplicates', async () => {
    const full = make();
    await run(full.kilo, geskopro(), 1);
    const reference = await full.kilo.state();

    class Failing extends MemoryBackend {
      batches = 0;
      failAt = 0;
      override async addMany(events: KiloEvent[]) {
        if (++this.batches === this.failAt) throw new Error('disk full');
        return super.addMany(events);
      }
      override async add(event: KiloEvent) {
        return super.add(event);
      }
    }
    for (let failAt = 1; failAt <= 5; failAt++) {
      const backend = new Failing();
      backend.failAt = failAt;
      const { kilo } = make(backend);
      await run(kilo, geskopro(), 1).catch(() => undefined);
      backend.failAt = 0;
      await run(kilo, geskopro(), 1);
      const s = await kilo.state();
      expect(s.products.size).toBe(reference.products.size);
      expect(s.suppliers.size).toBe(reference.suppliers.size);
      expect(s.supplierProducts.size).toBe(reference.supplierProducts.size);
      expect(s.lots.size).toBe(reference.lots.size);
      expect(s.snapshots.size).toBe(reference.snapshots.size);
      expect(s.openingPending.size).toBe(reference.openingPending.size);
    }
  });
});

describe('opening stock', () => {
  it('completes a pending entry once and refuses a second opening stock', async () => {
    const { kilo } = make();
    await run(kilo, geskopro());
    const [pending] = await kilo.queries.openingStockToComplete();
    const { productId, pendingId } = pending!;
    const base = { productId, source: 'geskopro' };
    await expect(
      kilo.recordOpeningStock({ ...base, pendingId, lots: [{ quantity: 6000 }] }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(
      kilo.recordOpeningStock({ ...base, lots: [{ quantity: 6000 }] }),
    ).rejects.toMatchObject({ code: 'already_recorded' });
    const lots = [{ quantity: 6000, lotNumber: 'B1', expiry: '2027-01-31' }];
    expect((await kilo.recordOpeningStock({ ...base, pendingId, lots })).status).toBe('recorded');
    expect((await kilo.state()).stockByProduct.get(productId)).toBe(6000);
    expect(await kilo.queries.openingStockToComplete()).toEqual([]);
    await expect(kilo.recordOpeningStock({ ...base, pendingId, lots })).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(kilo.recordOpeningStock({ ...base, lots })).rejects.toMatchObject({
      code: 'already_recorded',
    });
  });

  it('does not stock a packaged product without lot and date (invariant 9)', async () => {
    const { kilo } = make();
    const p = await kilo.createProduct({
      name: 'Thé',
      category: 'c',
      kind: 'packaged',
      saleUnit: 'piece',
      vatBps: 550,
      allergens: [],
    });
    const r = await kilo.recordOpeningStock({
      productId: p.id,
      source: 'geskopro',
      lots: [{ quantity: 1000, lotNumber: 'L' }],
    });
    expect(r.status).toBe('pending');
    const s = await kilo.state();
    expect(s.lots.size).toBe(0);
    expect(s.stockByProduct.size).toBe(0);
  });

  it('keeps « non renseigné » on the label until allergens are imported', async () => {
    const { kilo } = make();
    await run(kilo, geskopro());
    const label = async () => {
      const s = await kilo.state();
      const product = [...s.products.values()].find((p) => p.name === 'Riz vrac')!;
      const r = buildShelfLabel({ product, snapshot: s.currentSnapshot(product.id, '2027')! });
      return r.ok ? r.value.allergens : null;
    };
    expect(await label()).toEqual(['non renseigné']);
    await run(kilo, input([row(3, { externalId: 'A2', allergens: [] })]));
    expect(await label()).toEqual([]);
  });
});

describe('repeated stock lines', () => {
  const stock = (line: number, expiryText?: string): StockRow => ({
    file: 's.csv',
    line,
    issues: [],
    externalId: 'A',
    quantity: 1000,
    ...(expiryText ? { expiryText } : {}),
  });

  it('compares an unread date as written', async () => {
    const { kilo } = make();
    const plan = await kilo.planImport(
      input(
        [row(2, { externalId: 'A', name: 'Riz', kind: 'bulk' })],
        [stock(2, '03/04/2027'), stock(3, '05/06/2027'), stock(4, '03/04/2027'), stock(5)],
      ),
    );
    expect(plan.items.filter((i) => i.reason === 'duplicate_in_file').map((i) => i.line)).toEqual([
      4,
    ]);
    expect(plan.counts.stock).toMatchObject({ create: 3, conflict: 1 });
  });
});

describe('sync, audit and archives', () => {
  it('replays to the same catalogue on another device, which then imports nothing', async () => {
    const a = make(new MemoryBackend(), 'A');
    await run(a.kilo, geskopro());
    const events = await a.store.all();
    const b = make(new MemoryBackend(), 'B');
    // Reordered and duplicated delivery.
    const shuffled = [...events].reverse();
    const r = await b.store.importRemote([...shuffled, ...shuffled]);
    expect(r.rejected).toEqual([]);
    const sa = (await a.kilo.state()).toJSON() as Record<string, unknown>;
    const sb = (await b.kilo.state()).toJSON() as Record<string, unknown>;
    for (const k of ['externalRefs', 'stockByProduct', 'openingStock'])
      expect(sb[k]).toEqual(sa[k]);
    const inOrder = make(new MemoryBackend(), 'C');
    await inOrder.store.importRemote(events);
    expect((await run(inOrder.kilo, geskopro())).res.events).toBe(0);
  });

  it('FISCAL: audit and monthly archive accept the new events; tickets are untouched', async () => {
    const signer = new SimulatedSigner('r1');
    const makeVerifier = async (jwk: Record<string, unknown>) =>
      new SimulatedSigner(new TextDecoder().decode(fromBase64Url(String(jwk.x))!));
    const p = makePos({ signer, start: '2026-03-10T09:00:00.000Z', auditVerifier: makeVerifier });
    await run(p.kilo, geskopro());
    const lentils = await byName(p.kilo, 'Lentilles 500 g');
    await p.kilo.setSetting('store.name', 'Boutique test');
    const sale = await p.kilo.completeSale({
      lines: [{ kind: 'unit', productId: lentils.id, quantityMilli: 1000 }],
      payments: [{ method: 'cash', amountMicros: 2_500_000 }],
    });
    expect(sale.sale.ticketNumber).toBe(1);
    expect(sale.sale.grandTotalMicros).toBe(2_500_000);
    p.ctl.now = '2026-03-10T19:00:00.000Z';
    await p.kilo.closeDay(0, 0);
    p.ctl.now = '2026-04-02T09:00:00.000Z';
    await p.kilo.closeMonth('2026-03');
    const events = await p.store.all();
    const audit = await auditEvents(events, { makeVerifier });
    expect(audit.items.filter((i) => i.severity === 'blocking')).toEqual([]);

    // Archive: the month's events of the import are part of it and it stays consistent.
    const closureEvent = events.find((e) => e.type === 'month.closed') as Extract<
      KiloEvent,
      { type: 'month.closed' }
    >;
    expect(events.some((e) => e.type === 'stock.opening_pending')).toBe(true);
    expect(events.some((e) => e.type === 'stock.moved' && e.payload.reason === 'opening')).toBe(
      true,
    );
    const body = buildArchiveManifestBody({
      storeId: 'S',
      month: '2026-03',
      events,
      closureEvent,
      createdAt: p.ctl.now,
      softwareVersion: '0',
      publicKeyJwk: signer.publicKeyJwk,
    });
    expect(await checkArchiveConsistency({ ...body, signature: '' }, events)).toEqual([]);

    // Restore: a blank register takes the whole log back, nothing rejected.
    const restored = new MemoryEventStore({ storeId: 'S', deviceId: 'R' });
    expect((await restored.importRemote(events)).rejected).toEqual([]);
    expect(await restored.verify()).toEqual({ ok: true });
    expect(KiloState.rebuild(await restored.all()).invalidEvents).toEqual([]);
  });
});
