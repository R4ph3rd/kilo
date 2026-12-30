import {
  auditEvents,
  buildArchiveManifestBody,
  checkArchiveConsistency,
  fromBase64Url,
  parseArchive,
  serializeArchive,
  SimulatedSigner,
  validateEventShape,
  type KiloEvent,
} from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo, type CreateProductInput, type Kilo } from './commands.js';
import { KiloState } from './state.js';

const EAN = '4006381333931';
const G14 = '04006381333931';

const product = (name: string): CreateProductInput => ({
  name,
  category: 'c',
  kind: 'produce',
  saleUnit: 'kg',
  vatBps: 550,
  allergens: [],
});
const reference = { packSizeGrams: 5_000, purchasePriceHtMicros: 2_000_000 };

function device(id: string, startSecond: number, clock = '2026-01-05T09:00:00.000Z') {
  let n = 0;
  let t = startSecond;
  const store = new MemoryEventStore({
    storeId: 'S',
    deviceId: id,
    now: () => new Date(Date.UTC(2026, 0, 1, 8, 0, t++)).toISOString(),
    newId: () => `${id}-ev${++n}`,
  });
  let k = 0;
  const make = (at: string) =>
    createKilo({
      store,
      clock: () => at,
      actor: 'u1',
      role: 'manager',
      deviceId: id,
      signer: new SimulatedSigner(id),
      newId: () => `${id}-id${++k}`,
    });
  return { kilo: make(clock), store, make };
}

async function receive(kilo: Kilo, supplierId: string, raw: string, number: string) {
  const d = await kilo.openDelivery({ supplierId, number, date: '2026-01-05' });
  const scan = await kilo.scan(d.id, raw);
  await kilo.addLine(d.id, {
    supplierProductId: scan.proposal!.supplierProductId!,
    packCount: 1,
    priceMicros: 2_000_000,
    scannedCode: raw,
  });
  expect((await kilo.validateDelivery(d.id)).ok).toBe(true);
}

/** What receiving resolves a code to. */
async function received(kilo: Kilo, supplierId: string, raw: string) {
  const d = await kilo.openDelivery({ supplierId, number: 'probe', date: '2026-01-05' });
  const { match } = await kilo.scan(d.id, raw);
  return match.step === 'alias' || match.step === 'gtin-other-supplier'
    ? match.productId
    : match.step;
}

/** What the till resolves a code to (apps/desktop features/pos/model.ts). */
function till(s: KiloState, raw: string): string | undefined {
  const codes: Record<string, string> = {};
  for (const sp of s.supplierProducts.values())
    if (sp.gtin) codes[sp.gtin.padStart(14, '0')] = sp.productId;
  for (const a of s.codeAliases.values()) {
    const sp = s.supplierProducts.get(a.supplierProductId);
    if (sp) codes[a.rawCode] = sp.productId;
  }
  return codes[raw] ?? (raw === EAN ? codes[G14] : undefined);
}

/** QR and EAN linked to the wrong product, and the right product beside it. */
async function wrongLink() {
  const d = device('A', 0);
  const supplier = await d.kilo.createSupplier({ name: 'S1' });
  const wrong = await d.kilo.createProduct(product('Wrong'));
  const right = await d.kilo.createProduct(product('Right'));
  const linked = await d.kilo.linkCode({
    raw: 'QR-1',
    supplierId: supplier.id,
    productId: wrong.id,
    newReference: reference,
  });
  await d.kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: wrong.id,
    gtin: EAN,
    ...reference,
  });
  return { ...d, supplier, wrong, right, linked };
}

describe('reassignCode', () => {
  it.each([
    ['alias', 'QR-1'],
    ['reference GTIN', EAN],
  ])('%s: the next scan gives the right product, the earlier lot stays', async (_n, raw) => {
    const { kilo, store, supplier, wrong, right } = await wrongLink();
    await receive(kilo, supplier.id, raw, 'BL-1');
    const before = await store.all();
    const lots = [...(await kilo.state()).lots.values()];

    const r = await kilo.reassignCode({
      raw,
      supplierId: supplier.id,
      productId: right.id,
      newReference: reference,
      reason: ' wrong tap ',
    });
    expect(r.fromProductId).toBe(wrong.id);
    expect(await received(kilo, supplier.id, raw)).toBe(right.id);
    let s = await kilo.state();
    expect(till(s, raw)).toBe(right.id);
    expect([...s.lots.values()]).toEqual(lots);
    expect(s.stockByProduct.get(wrong.id)).toBe(5_000);
    expect((await store.all()).slice(0, before.length)).toEqual(before);

    await receive(kilo, supplier.id, raw, 'BL-2');
    s = await kilo.state();
    expect(s.stockByProduct.get(right.id)).toBe(5_000);
    expect(s.stockByProduct.get(wrong.id)).toBe(5_000);
    expect(await kilo.queries.duplicateCodes()).toEqual([]);
    const moved = (await store.all()).find((e) => e.type === 'code_alias.reassigned')!;
    expect(moved.payload).toMatchObject({
      key: raw === EAN ? G14 : raw,
      toSupplierProductId: r.supplierProduct.id,
      reason: 'wrong tap',
    });
  });

  it('can be corrected back', async () => {
    const { kilo, supplier, wrong, right, linked } = await wrongLink();
    await kilo.reassignCode({
      raw: 'QR-1',
      supplierId: supplier.id,
      productId: right.id,
      newReference: reference,
    });
    await kilo.reassignCode({
      raw: 'QR-1',
      supplierId: supplier.id,
      productId: wrong.id,
      supplierProductId: linked.supplierProduct.id,
    });
    expect(await received(kilo, supplier.id, 'QR-1')).toBe(wrong.id);
    expect(till(await kilo.state(), 'QR-1')).toBe(wrong.id);
  });

  it('refuses with typed errors and writes nothing', async () => {
    const { kilo, store, supplier, wrong, right } = await wrongLink();
    for (const pack of [1_000, 2_000])
      await kilo.createSupplierProduct({
        supplierId: supplier.id,
        productId: right.id,
        packSizeGrams: pack,
        purchasePriceHtMicros: 1,
      });
    const before = (await store.all()).length;
    const move = (raw: string, productId: string) =>
      kilo.reassignCode({ raw, supplierId: supplier.id, productId });
    await expect(move('QR-UNKNOWN', right.id)).rejects.toMatchObject({ code: 'code_unknown' });
    await expect(move('QR-1', wrong.id)).rejects.toMatchObject({ code: 'code_same_owner' });
    await expect(move('QR-1', right.id)).rejects.toMatchObject({ code: 'ambiguous_reference' });
    await expect(move(']C110LOT42', right.id)).rejects.toMatchObject({
      code: 'code_not_rememberable',
    });
    expect((await store.all()).length).toBe(before);
  });

  it('is accepted by the audit, a restored copy, a snapshot and an archive', async () => {
    const { kilo, store, make, supplier, right } = await wrongLink();
    await kilo.reassignCode({
      raw: 'QR-1',
      supplierId: supplier.id,
      productId: right.id,
      newReference: reference,
    });
    await make('2026-02-10T09:00:00.000Z').closeMonth('2026-01');
    const events = await store.all();
    for (const e of events) expect(validateEventShape(e)).toBeUndefined();
    expect(await store.verify()).toEqual({ ok: true });
    // The simulator's "public key" carries its secret: rebuild a verifier from it.
    const audit = await auditEvents(events, {
      makeVerifier: async (jwk) =>
        new SimulatedSigner(new TextDecoder().decode(fromBase64Url(String(jwk.x))!)),
    });
    expect(audit.items.filter((i) => i.severity === 'blocking')).toEqual([]);

    // Backup and restore carry the events as JSON; a blank store takes them back.
    const copy = device('R', 500);
    await copy.store.importRemote(JSON.parse(JSON.stringify(events)) as KiloEvent[]);
    const state = await copy.kilo.state();
    expect(state.invalidEvents).toEqual([]);
    expect(await received(copy.kilo, supplier.id, 'QR-1')).toBe(right.id);

    const live = KiloState.rebuild(events);
    const restored = KiloState.fromSnapshot(structuredClone(live.toSnapshot()))!;
    expect(restored.toJSON()).toEqual(live.toJSON());

    const closure = events.find((e) => e.type === 'month.closed')!;
    const manifest = {
      ...buildArchiveManifestBody({
        storeId: 'S',
        month: '2026-01',
        events,
        closureEvent: closure as Extract<KiloEvent, { type: 'month.closed' }>,
        createdAt: '2026-02-10T09:00:00.000Z',
        softwareVersion: 'test',
        publicKeyJwk: {},
      }),
      signature: 'unchecked',
    };
    const parsed = parseArchive(serializeArchive(manifest, events));
    expect(parsed.ok).toBe(true);
    if (parsed.ok)
      expect(await checkArchiveConsistency(parsed.manifest, parsed.events)).toEqual([]);
  });
});

describe('reassignment across offline devices', () => {
  /** Two devices share the wrong link; each may then act on its own. */
  async function split() {
    const a = await wrongLink();
    const b = device('B', 100);
    await b.store.importRemote(await a.store.all());
    return { a, b };
  }

  async function view(batches: KiloEvent[][], supplierId: string) {
    const c = device('C', 1000);
    for (const batch of batches) {
      await c.store.importRemote(batch);
      await c.kilo.state();
    }
    const state = await c.kilo.state();
    expect(state.invalidEvents).toEqual([]);
    const duplicates = await c.kilo.queries.duplicateCodes();
    return {
      till: [till(state, 'QR-1'), till(state, EAN)],
      duplicates,
      receiving: [
        await received(c.kilo, supplierId, 'QR-1'),
        await received(c.kilo, supplierId, EAN),
      ],
    };
  }

  async function orders(x: KiloEvent[], y: KiloEvent[]) {
    return [
      [x, y],
      [y, x],
      [[...y].reverse(), [...x].reverse()],
      [y, x, y],
    ];
  }

  it('gives the right product on both devices in either import order', async () => {
    const { a, b } = await split();
    for (const raw of ['QR-1', EAN])
      await a.kilo.reassignCode({
        raw,
        supplierId: a.supplier.id,
        productId: a.right.id,
        newReference: reference,
      });
    await b.kilo.createProduct(product('unrelated'));
    for (const batches of await orders(await a.store.all(), await b.store.all())) {
      const v = await view(batches, a.supplier.id);
      expect(v.till).toEqual([a.right.id, a.right.id]);
      expect(v.receiving).toEqual([a.right.id, a.right.id]);
      expect(v.duplicates).toEqual([]);
    }
  });

  it('lets the later of two concurrent reassignments win everywhere', async () => {
    const { a, b } = await split();
    const onA = await a.kilo.reassignCode({
      raw: 'QR-1',
      supplierId: a.supplier.id,
      productId: a.right.id,
      newReference: reference,
    });
    const third = await b.kilo.createProduct(product('Third'));
    await b.kilo.reassignCode({
      raw: 'QR-1',
      supplierId: a.supplier.id,
      productId: third.id,
      newReference: reference,
    });
    expect(onA.key).toBe('QR-1');
    for (const batches of await orders(await a.store.all(), await b.store.all())) {
      const v = await view(batches, a.supplier.id);
      expect(v.till[0]).toBe(third.id);
      expect(v.receiving[0]).toBe(third.id);
      expect(v.duplicates).toEqual([]);
    }
  });

  it('settles a conflict, and lists one made later', async () => {
    const a = device('A', 0);
    const supplier = await a.kilo.createSupplier({ name: 'S1' });
    const b = device('B', 100);
    await b.store.importRemote(await a.store.all());
    const scan = (kilo: Kilo, name: string) =>
      kilo.createFromScan({
        raw: 'QR-1',
        supplierId: supplier.id,
        product: product(name),
        reference,
      });
    const first = await scan(a.kilo, 'first');
    const second = await scan(b.kilo, 'second');
    await a.store.importRemote(await b.store.all());
    expect(await a.kilo.queries.duplicateCodes()).toHaveLength(1);
    await a.kilo.reassignCode({
      raw: 'QR-1',
      supplierId: supplier.id,
      productId: second.product.id,
    });
    expect(await a.kilo.queries.duplicateCodes()).toEqual([]);
    expect(await received(a.kilo, supplier.id, 'QR-1')).toBe(second.product.id);

    // A third device claims the code after the correction, without having seen it.
    const late = device('L', 5000);
    await late.store.importRemote(
      (await a.store.all()).filter((e) => e.type === 'supplier.created'),
    );
    const third = await scan(late.kilo, 'third');
    await a.store.importRemote(await late.store.all());
    expect(await received(a.kilo, supplier.id, 'QR-1')).toBe(second.product.id);
    expect(till(await a.kilo.state(), 'QR-1')).toBe(second.product.id);
    expect(await a.kilo.queries.duplicateCodes()).toMatchObject([
      { winner: { productId: second.product.id }, others: [{ productId: third.product.id }] },
    ]);
    expect(first.product.id).not.toBe(second.product.id);
  });
});
