// F3 of the M10 review: what a phone and a till can do to one delivery while offline.
import type { KiloEvent } from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo } from './commands.js';
import { KiloState } from './state.js';
import { deliveryIssues, type DeliveryAlert } from './issues.js';
import { makeKilo } from './test-util.js';
import { device, permutations, pull, sync, type Device } from './two-devices.test-util.js';

const parcel = {
  packCount: 1,
  priceMicros: 1_000_000,
  lotNumber: 'L1',
  expiry: '2027-01-01',
  expiryKind: 'DLC' as const,
};

/** A, B and C share an open delivery holding one line of one pack of 6. */
async function shared() {
  const a = device('A', 0);
  const supplier = await a.kilo.createSupplier({ name: 'Moulin' });
  const product = await a.kilo.createProduct({
    name: 'Lentilles',
    category: 'c',
    kind: 'packaged',
    saleUnit: 'piece',
    vatBps: 550,
    allergens: [],
  });
  const sp = await a.kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: product.id,
    packSizeUnits: 6_000,
    purchasePriceHtMicros: 1_000_000,
  });
  const delivery = await a.kilo.openDelivery({
    supplierId: supplier.id,
    number: 'BL-7',
    date: '2026-01-05',
  });
  const line = await a.kilo.addLine(delivery.id, { ...parcel, supplierProductId: sp.id });
  const b = device('B', 100);
  const c = device('C', 200);
  await pull(b, a);
  await pull(c, a);
  const validate = async (d: Device) =>
    expect((await d.kilo.validateDelivery(delivery.id)).ok).toBe(true);
  const issues = (d: Device) => d.kilo.queries.deliveryIssues(delivery.id);
  const stock = async (d: Device) => (await d.kilo.state()).stockByProduct.get(product.id);
  const add = (d: Device, lotNumber: string) =>
    d.kilo.addLine(delivery.id, { ...parcel, packCount: 5, lotNumber, supplierProductId: sp.id });
  return { a, b, c, supplier, product, sp, delivery, line, validate, issues, stock, add };
}

/** The same logs reaching a new device in every order. */
async function everyOrder(devices: Device[]) {
  const logs = await Promise.all(devices.map((d) => d.store.all()));
  return permutations(logs).map((order) => {
    // Own events are in order; another device's can be seen first.
    const events = order.flat() as KiloEvent[];
    const opened = events.filter((e) => e.type === 'delivery.opened');
    return KiloState.rebuild([...opened, ...events]);
  });
}

/** As validations were written before M10: without the validated lines. */
function legacy(events: readonly KiloEvent[]): KiloState {
  return KiloState.rebuild(
    events.map((e) =>
      e.type === 'delivery.validated' ? { ...e, payload: { deliveryId: e.payload.deliveryId } } : e,
    ),
  );
}

const summary = (s: KiloState) =>
  deliveryIssues(s).map((i) => [i.code, i.lines.map((l) => l.lineId), i.lots.length]);

describe('a line added on another device after the validation', () => {
  it('is listed on every device, whatever the arrival order', async () => {
    const t = await shared();
    const late = await t.add(t.b, 'L2');
    await t.validate(t.a);
    await sync(t.a, t.b, t.c);
    for (const d of [t.a, t.b, t.c]) {
      expect(await t.issues(d)).toMatchObject([
        {
          code: 'line_not_stocked',
          deliveryNoteNumber: 'BL-7',
          supplierName: 'Moulin',
          lines: [
            {
              lineId: late.id,
              productName: 'Lentilles',
              quantity: 30_000,
              lotNumber: 'L2',
              deviceId: 'B',
              lotIds: [],
            },
          ],
          lots: [],
          devices: ['A', 'B'],
        },
      ]);
      expect(await t.stock(d)).toBe(6_000);
    }
    const found = (await everyOrder([t.a, t.b, t.c])).map(summary);
    expect(found).toEqual(found.map(() => [['line_not_stocked', [late.id], 0]]));
    expect(summary(legacy(await t.a.store.all()))).toEqual(found[0]);
  });

  it('a changed line says which lot was stocked', async () => {
    const t = await shared();
    const changed = await t.b.kilo.updateDraftLine(t.delivery.id, t.line.id, { packCount: 3 });
    await t.validate(t.a);
    await sync(t.a, t.b);
    for (const s of [await t.a.kilo.state(), legacy(await t.b.store.all())])
      expect(deliveryIssues(s)).toMatchObject([
        {
          code: 'line_changed_not_stocked',
          lines: [{ lineId: changed.id, quantity: 18_000, lotIds: [] }],
          lots: [{ lotNumber: 'L1', quantity: 6_000, deviceId: 'A' }],
        },
      ]);
  });
});

describe('a delivery validated on two devices', () => {
  it('lists both lots on every device', async () => {
    const t = await shared();
    await t.validate(t.a);
    await t.validate(t.b);
    await sync(t.a, t.b, t.c);
    for (const d of [t.a, t.b, t.c]) {
      const [found, ...rest] = await t.issues(d);
      expect(rest).toEqual([]);
      expect(found).toMatchObject({
        code: 'validated_twice',
        lines: [],
        lots: [{ quantity: 6_000 }, { quantity: 6_000 }],
        validations: [{ deviceId: 'A' }, { deviceId: 'B' }],
        devices: ['A', 'B'],
      });
      expect(await t.stock(d)).toBe(12_000);
    }
    const found = (await everyOrder([t.a, t.b])).map((s) => deliveryIssues(s)[0]!.issueId);
    expect(new Set(found).size).toBe(1);
    expect(summary(legacy(await t.a.store.all()))).toEqual([['validated_twice', [], 2]]);
  });
});

describe('one line changed on two devices', () => {
  async function both() {
    const t = await shared();
    const versions = [];
    for (const d of [t.a, t.b])
      versions.push(
        await d.kilo.updateDraftLine(t.delivery.id, t.line.id, { packCount: 2, netUnits: null }),
      );
    await sync(t.a, t.b);
    return { ...t, versions: versions.map((v) => v.id).sort() };
  }

  it('lists both versions until one is removed', async () => {
    const t = await both();
    for (const d of [t.a, t.b]) {
      const [found] = await t.issues(d);
      expect(found!.code).toBe('line_changed_twice');
      expect(found!.lines.map((l) => [l.lineId, l.packCount])).toEqual(
        t.versions.map((v) => [v, 2]),
      );
      expect(found!.devices).toEqual(['A', 'B']);
    }
    await t.a.kilo.removeLine({ deliveryId: t.delivery.id, lineId: t.versions[0]! });
    expect(await t.issues(t.a)).toEqual([]);
  });

  it('is one warning after a validation that stocked both', async () => {
    const t = await both();
    await t.validate(t.a);
    expect(await t.issues(t.a)).toMatchObject([
      { code: 'line_changed_twice', lots: [{ quantity: 12_000 }, { quantity: 12_000 }] },
    ]);
  });
});

describe('one device alone raises nothing', () => {
  it('with edited, removed, identical and internal-lot lines, old validations too', async () => {
    const t = await shared();
    const twin = await t.a.kilo.addLine(t.delivery.id, { ...parcel, supplierProductId: t.sp.id });
    await t.a.kilo.updateDraftLine(t.delivery.id, twin.id, { packCount: 4 });
    const gone = await t.add(t.a, 'L9');
    await t.a.kilo.removeLine({ deliveryId: t.delivery.id, lineId: gone.id });
    const produce = await t.a.kilo.createProduct({
      name: 'Pommes',
      category: 'c',
      kind: 'produce',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    const apples = await t.a.kilo.createSupplierProduct({
      supplierId: t.supplier.id,
      productId: produce.id,
      packSizeGrams: 5_000,
      purchasePriceHtMicros: 1,
    });
    await t.a.kilo.addLine(t.delivery.id, {
      supplierProductId: apples.id,
      packCount: 2,
      priceMicros: 1,
      origin: 'France',
    });
    expect(await t.issues(t.a)).toEqual([]);
    await t.validate(t.a);
    expect(await t.issues(t.a)).toEqual([]);
    expect(deliveryIssues(legacy(await t.a.store.all()))).toEqual([]);
  });
});

describe('a line removed on one device and stocked by another', () => {
  async function removedElsewhere() {
    const t = await shared();
    await t.b.kilo.removeLine({ deliveryId: t.delivery.id, lineId: t.line.id });
    await t.validate(t.a);
    await sync(t.a, t.b, t.c);
    return t;
  }

  it('is listed with its lots on every device, in any sync order, and can be closed', async () => {
    const t = await removedElsewhere();
    const lists: DeliveryAlert[][] = [];
    for (const d of [t.a, t.b, t.c]) lists.push(await t.issues(d));
    expect(lists[0]).toMatchObject([
      {
        code: 'line_removed_but_stocked',
        lines: [{ lineId: t.line.id, quantity: 6_000, lotNumber: 'L1' }],
        lots: [{ lotNumber: 'L1', quantity: 6_000, deviceId: 'A' }],
        devices: ['A', 'B'],
      },
    ]);
    expect(lists[0]![0]!.lines[0]!.lotIds).toEqual([lists[0]![0]!.lots[0]!.lotId]);
    expect(lists).toEqual(lists.map(() => lists[0]));
    const found = (await everyOrder([t.a, t.b, t.c])).map((s) => deliveryIssues(s));
    expect(found).toEqual(found.map(() => lists[0]));
    expect(summary(legacy(await t.b.store.all()))).toEqual([
      ['line_removed_but_stocked', [t.line.id], 1],
    ]);

    await t.b.kilo.closeIssue({ issueId: lists[0]![0]!.issueId, note: 'compte fait' });
    await sync(t.a, t.b, t.c);
    for (const d of [t.a, t.b, t.c]) expect(await t.issues(d)).toEqual([]);
    expect(await t.stock(t.a)).toBe(6_000);
  });

  it('counts when the removed version is an edit of the stocked line', async () => {
    const t = await shared();
    const edit = await t.b.kilo.updateDraftLine(t.delivery.id, t.line.id, { packCount: 2 });
    await t.b.kilo.removeLine({ deliveryId: t.delivery.id, lineId: edit.id });
    await t.validate(t.a);
    await sync(t.a, t.b);
    for (const s of [await t.b.kilo.state(), legacy(await t.a.store.all())])
      expect(summary(s)).toEqual([['line_removed_but_stocked', [t.line.id], 1]]);
  });

  it('counts for one of two versions both stocked', async () => {
    const t = await shared();
    const a = await t.a.kilo.updateDraftLine(t.delivery.id, t.line.id, { packCount: 2 });
    const b = await t.b.kilo.updateDraftLine(t.delivery.id, t.line.id, { packCount: 3 });
    await sync(t.a, t.b);
    await t.b.kilo.removeLine({ deliveryId: t.delivery.id, lineId: b.id });
    await t.validate(t.a);
    await sync(t.a, t.b);
    for (const s of [await t.b.kilo.state(), legacy(await t.a.store.all())]) {
      expect(summary(s)).toEqual([['line_removed_but_stocked', [b.id], 1]]);
      expect(s.activeLines(t.delivery.id).map((l) => l.id)).toEqual([a.id]);
    }
  });

  it('never appears for a removal the validating device knew of', async () => {
    for (const where of ['same', 'other'] as const) {
      const t = await shared();
      // A twin stays, so that an old validation has a line of the same goods to choose from.
      await t.a.kilo.addLine(t.delivery.id, { ...parcel, supplierProductId: t.sp.id });
      const edit = await t.a.kilo.updateDraftLine(t.delivery.id, t.line.id, { packCount: 2 });
      await t.a.kilo.removeLine({ deliveryId: t.delivery.id, lineId: edit.id });
      const gone = await t.add(t.a, 'L2');
      await t.a.kilo.removeLine({ deliveryId: t.delivery.id, lineId: gone.id });
      if (where === 'other') await pull(t.b, t.a);
      await t.validate(where === 'same' ? t.a : t.b);
      await sync(t.a, t.b);
      expect(await t.issues(t.a)).toEqual([]);
      expect(summary(legacy(await t.a.store.all()))).toEqual([]);
    }
  });
});

describe('lots of a validation written before M10', () => {
  it('are matched to the line with the same date', async () => {
    const t = await shared();
    // Its ids sort first: without the date it would be taken for the stocked line.
    const early = device('0', 300);
    await pull(early, t.a);
    const late = await early.kilo.addLine(t.delivery.id, {
      ...parcel,
      expiry: '2027-06-30',
      supplierProductId: t.sp.id,
    });
    await t.validate(t.a);
    await sync(t.a, early);
    expect(summary(legacy(await t.a.store.all()))).toEqual([['line_not_stocked', [late.id], 0]]);
  });
});

describe('settling a warning', () => {
  it('hides it everywhere, keeps who and why, and changes no stock', async () => {
    const t = await shared();
    await t.add(t.b, 'L2');
    await t.validate(t.a);
    await sync(t.a, t.b);
    const [found] = await t.issues(t.a);
    const stockBefore = await t.stock(t.a);
    await t.a.kilo.closeIssue({ issueId: found!.issueId, note: 'Recu dans BL-8' });
    const events = (await t.a.store.all()).length;
    await t.a.kilo.closeIssue({ issueId: found!.issueId, note: 'encore' });
    expect((await t.a.store.all()).length).toBe(events);
    await sync(t.a, t.b);
    for (const d of [t.a, t.b]) {
      expect(await t.issues(d)).toEqual([]);
      expect((await d.kilo.state()).settledIssues.get(found!.issueId)).toMatchObject({
        actor: 'user-A',
        note: 'Recu dans BL-8',
      });
    }
    expect(await t.stock(t.a)).toBe(stockBefore);
    const audit = await t.a.kilo.auditChain();
    expect(audit.ok).toBe(true);
  });

  it('a new fact reopens: a third validation', async () => {
    const t = await shared();
    await t.validate(t.a);
    await t.validate(t.b);
    await sync(t.a, t.b);
    const [found] = await t.issues(t.a);
    await t.a.kilo.closeIssue({ issueId: found!.issueId, note: 'corrige' });
    await t.validate(t.c);
    await sync(t.a, t.c);
    expect(await t.issues(t.a)).toMatchObject([{ code: 'validated_twice' }]);
  });

  it('needs an open warning, a note and the right role', async () => {
    const t = await shared();
    await t.validate(t.a);
    await t.validate(t.b);
    await sync(t.a, t.b);
    const issueId = (await t.issues(t.a))[0]!.issueId;
    await expect(t.a.kilo.closeIssue({ issueId, note: ' ' })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(
      t.a.kilo.closeIssue({ issueId: 'delivery:line_not_stocked:x:y', note: 'n' }),
    ).rejects.toMatchObject({ code: 'not_found' });
    const as = (role: 'cashier' | 'receiver') =>
      createKilo({
        store: t.a.store as MemoryEventStore,
        clock: () => '2026-01-05T09:00:00.000Z',
        actor: 'u2',
        role,
        deviceId: 'A',
      });
    await expect(as('cashier').closeIssue({ issueId, note: 'n' })).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(
      as('receiver').closeIssue({ issueId: 'opening:x', note: 'n' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await as('receiver').closeIssue({ issueId, note: 'vu' });
    expect(await as('receiver').queries.deliveryIssues()).toEqual([]);
  });

  it('closes a double opening stock too', async () => {
    const { kilo } = makeKilo();
    await expect(kilo.closeIssue({ issueId: 'opening:x', note: 'n' })).rejects.toMatchObject({
      code: 'not_found',
    });
    const a = device('A', 0);
    const p = await a.kilo.createProduct({
      name: 'Sel',
      category: 'c',
      kind: 'produce',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    const b = device('B', 100);
    await pull(b, a);
    for (const d of [a, b])
      await d.kilo.recordOpeningStock({
        productId: p.id,
        source: 'geskopro',
        lots: [{ quantity: 1_000 }],
      });
    await sync(a, b);
    const [found] = await a.kilo.queries.openingConflicts();
    await a.kilo.closeIssue({ issueId: found!.issueId, note: 'inventaire fait' });
    expect(await a.kilo.queries.openingConflicts()).toEqual([]);
  });
});
