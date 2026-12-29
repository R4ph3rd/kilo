import { auditEvents, validateEventShape, type KiloEvent } from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo, type LineInput } from './commands.js';
import { KiloState } from './state.js';
import { makeKilo, seedCatalogue } from './test-util.js';

const DAY = '2026-01-05';

async function setup() {
  const { kilo, store } = makeKilo();
  const c = await seedCatalogue(kilo);
  const d = await kilo.openDelivery({ supplierId: c.supplier.id, number: 'BL-1', date: DAY });
  const packaged: LineInput = {
    supplierProductId: c.spPackaged.id,
    packCount: 1,
    priceMicros: 1_500_000,
    lotNumber: 'L1',
    expiry: '2027-01-01',
    expiryKind: 'DDM',
    scannedCode: 'QR-WRONG',
  };
  const produce: LineInput = {
    supplierProductId: c.spProduce.id,
    packCount: 1,
    priceMicros: 2_000_000,
  };
  return { kilo, store, c, d, packaged, produce };
}

/** A second register that has received `events`. */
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

const types = (events: KiloEvent[]) => events.map((e) => e.type);

describe('removeLine', () => {
  it('appends one event, keeps the earlier ones and writes nothing the second time', async () => {
    const { kilo, store, d, packaged } = await setup();
    const line = await kilo.addLine(d.id, packaged);
    const before = await store.all();
    expect(
      await kilo.removeLine({ deliveryId: d.id, lineId: line.id, reason: '  wrong scan ' }),
    ).toEqual({ removed: true });
    const after = await store.all();
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after).toHaveLength(before.length + 1);
    expect(after.at(-1)).toMatchObject({
      type: 'delivery.line_cancelled',
      payload: { deliveryId: d.id, lineId: line.id, reason: 'wrong scan' },
    });
    expect(validateEventShape(after.at(-1))).toBeUndefined();
    expect((await kilo.state()).activeLines(d.id)).toEqual([]);

    expect(await kilo.removeLine({ deliveryId: d.id, lineId: line.id })).toEqual({
      removed: false,
    });
    expect(await store.all()).toHaveLength(after.length);
    // The chain audit does not take the withdrawal for a destructive event.
    const audit = await auditEvents(await store.all());
    expect(audit.items.filter((i) => i.check === 'event_type' || i.check === 'hash')).toEqual([]);
  });

  it('refuses a payload with an unknown field or a missing reason', async () => {
    const { kilo, store, d, packaged } = await setup();
    const line = await kilo.addLine(d.id, packaged);
    await kilo.removeLine({ deliveryId: d.id, lineId: line.id });
    const e = (await store.all()).at(-1)!;
    expect(validateEventShape({ ...e, payload: { ...e.payload, extra: 1 } })).toMatch(/extra/);
    expect(validateEventShape({ ...e, payload: { deliveryId: d.id, lineId: line.id } })).toMatch(
      /reason/,
    );
  });

  it('gives typed errors: unknown delivery, unknown or replaced line, validated delivery', async () => {
    const { kilo, d, produce } = await setup();
    await expect(kilo.removeLine({ deliveryId: 'nope', lineId: 'x' })).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(kilo.removeLine({ deliveryId: d.id, lineId: 'x' })).rejects.toMatchObject({
      code: 'line_not_found',
    });
    const first = await kilo.addLine(d.id, produce);
    const second = await kilo.updateDraftLine(d.id, first.id, { packCount: 2 });
    await expect(kilo.removeLine({ deliveryId: d.id, lineId: first.id })).rejects.toMatchObject({
      code: 'line_not_found',
    });
    expect((await kilo.validateDelivery(d.id)).ok).toBe(true);
    await expect(kilo.removeLine({ deliveryId: d.id, lineId: second.id })).rejects.toMatchObject({
      code: 'delivery_not_open',
    });
  });

  it('writes no lot, stock, price, alias or label for a removed line and is not blocked by it', async () => {
    const { kilo, c, d, packaged, produce } = await setup();
    // Invalid as it is (no lot, no date): once removed it must not block.
    const wrong = await kilo.addLine(d.id, { ...packaged, lotNumber: null, expiry: null });
    await kilo.addLine(d.id, produce);
    expect((await kilo.validateDelivery(d.id)).ok).toBe(false);
    await kilo.removeLine({ deliveryId: d.id, lineId: wrong.id });
    const result = await kilo.validateDelivery(d.id);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const s = await kilo.state();
    expect([...s.lots.values()].map((l) => l.productId)).toEqual([c.produce.id]);
    expect(s.stockByProduct.get(c.packaged.id)).toBeUndefined();
    expect(types(result.events)).not.toContain('code_alias.created');
    expect(types(result.events)).not.toContain('supplier_product.price_updated');
    expect(types(result.events).filter((t) => t === 'label.queued')).toHaveLength(1);
    expect(s.supplierProducts.get(c.spPackaged.id)!.purchasePriceHtMicros).toBe(1_000_000);
  });

  it('cannot validate a delivery whose lines are all removed', async () => {
    const { kilo, d, produce } = await setup();
    const line = await kilo.addLine(d.id, produce);
    await kilo.removeLine({ deliveryId: d.id, lineId: line.id });
    const result = await kilo.validateDelivery(d.id);
    expect(result).toMatchObject({ ok: false, errors: [{ code: 'no_lines' }] });
  });

  it('stays removed whatever the arrival order, duplicates included', async () => {
    const { kilo, store, d, produce } = await setup();
    const line = await kilo.addLine(d.id, produce);
    await kilo.removeLine({ deliveryId: d.id, lineId: line.id });
    const events = await store.all();
    const reference = KiloState.rebuild(events);
    const orders = [
      [...events].reverse(),
      [events.at(-1)!, ...events.slice(0, -1)],
      [...events, ...events],
    ];
    for (const order of orders) {
      const s = KiloState.rebuild(order.slice());
      expect(s.activeLines(d.id)).toEqual([]);
    }
    // Removal before the line it removes, with the delivery already known.
    const late = events.filter((e) => e.type !== 'delivery.line_added');
    const s = KiloState.rebuild([...late, ...events]);
    expect(s.activeLines(d.id)).toEqual([]);
    expect(s.cancelledLines).toEqual(reference.cancelledLines);
  });

  it('keeps an edit made on another device removed too', async () => {
    const a = await setup();
    const line = await a.kilo.addLine(a.d.id, a.produce);
    const b = device('B', 1000);
    await b.store.importRemote(await a.store.all());
    await b.kilo.updateDraftLine(a.d.id, line.id, { packCount: 3 });
    await a.kilo.removeLine({ deliveryId: a.d.id, lineId: line.id });
    const onA = await a.store.all();
    const onB = await b.store.all();
    for (const batches of [
      [onA, onB],
      [onB, onA],
      [onB, onA, onB],
    ]) {
      const c = device('C', 2000);
      for (const batch of batches) await c.store.importRemote(batch);
      expect((await c.kilo.state()).activeLines(a.d.id)).toEqual([]);
    }
  });

  it('never undoes a validation made on another device', async () => {
    const a = await setup();
    const line = await a.kilo.addLine(a.d.id, a.packaged);
    const b = device('B', 1000);
    await b.store.importRemote(await a.store.all());
    expect((await b.kilo.validateDelivery(a.d.id)).ok).toBe(true);
    await a.kilo.removeLine({ deliveryId: a.d.id, lineId: line.id });
    const onA = await a.store.all();
    const onB = await b.store.all();
    for (const batches of [
      [onA, onB],
      [onB, onA],
      [onB, onA, onA],
    ]) {
      const c = device('C', 2000);
      for (const batch of batches) await c.store.importRemote(batch);
      const s = await c.kilo.state();
      expect(s.deliveries.get(a.d.id)!.delivery.status).toBe('validated');
      expect(s.lots.size).toBe(1);
      expect(s.stockByProduct.get(a.c.packaged.id)).toBe(12_000);
      expect(s.supplierProducts.get(a.c.spPackaged.id)!.purchasePriceHtMicros).toBe(1_500_000);
      expect(s.activeLines(a.d.id)).toEqual([]);
      // The reference was received, even though the line is no longer listed.
      const next = await c.kilo.openDelivery({
        supplierId: a.c.supplier.id,
        number: 'BL-2',
        date: DAY,
      });
      const scan = await c.kilo.scan(next.id, 'QR-WRONG');
      expect(scan.proposal?.priceFromLastReceipt).toBe(true);
    }
  });
});

describe('scan: origin of fruit and vegetables', () => {
  async function produceScan(defaultOrigin: string | undefined) {
    const { kilo } = makeKilo();
    const supplier = await kilo.createSupplier({ name: 'S1' });
    const product = await kilo.createProduct({
      name: 'Courgettes',
      category: 'Légumes',
      kind: 'produce',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
      ...(defaultOrigin ? { defaultOrigin } : {}),
    });
    const sp = await kilo.createSupplierProduct({
      supplierId: supplier.id,
      productId: product.id,
      packSizeGrams: 5_000,
      purchasePriceHtMicros: 2_000_000,
    });
    await kilo.addCodeAlias({ rawCode: 'QR-COURG', codeType: 'QR', supplierProductId: sp.id });
    const open = () => kilo.openDelivery({ supplierId: supplier.id, number: 'BL', date: DAY });
    return { kilo, sp, open };
  }

  it('is not complete without an origin', async () => {
    const { kilo, open } = await produceScan(undefined);
    const scan = await kilo.scan((await open()).id, 'QR-COURG');
    expect(scan.complete).toBe(false);
    expect(scan.missing).toEqual(['origin']);
  });

  it('is complete with the origin of the product', async () => {
    const { kilo, open } = await produceScan('France');
    const scan = await kilo.scan((await open()).id, 'QR-COURG');
    expect(scan.complete).toBe(true);
    expect(scan.missing).toEqual([]);
  });

  it('is complete with the origin of the last receipt', async () => {
    const { kilo, sp, open } = await produceScan(undefined);
    const d = await open();
    await kilo.addLine(d.id, {
      supplierProductId: sp.id,
      packCount: 1,
      priceMicros: 2_000_000,
      origin: 'Espagne',
    });
    expect((await kilo.validateDelivery(d.id)).ok).toBe(true);
    const scan = await kilo.scan((await open()).id, 'QR-COURG');
    expect(scan.complete).toBe(true);
  });
});
