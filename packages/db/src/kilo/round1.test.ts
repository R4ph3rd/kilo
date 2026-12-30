// Review round 1 of M10: F1 (dates), F4 (item codes), F7 (opening stock), F9 (late clock).
import type { ImportInput, KiloEvent } from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { createKilo } from './commands.js';
import { KiloState } from './state.js';
import { makeKilo } from './test-util.js';
import { device, permutations, pull, sync, type Device } from './two-devices.test-util.js';

const product = (name: string) => ({
  name,
  category: 'c',
  kind: 'packaged' as const,
  saleUnit: 'piece' as const,
  vatBps: 550,
  allergens: [],
});
const reference = { packSizeUnits: 1_000, purchasePriceHtMicros: 1_000_000 };
const lot = (expiry: string) => ({
  quantity: 5_000,
  lotNumber: 'L1',
  expiry,
  expiryKind: 'DLC' as const,
});

describe('F1: a date that does not exist', () => {
  it.each(['2027-02-31', '2027-13-45', '2027-02-29', '2027-00-10'])(
    'opening stock refuses %s and writes nothing',
    async (expiry) => {
      const { kilo, store } = makeKilo();
      const p = await kilo.createProduct(product('P'));
      const before = (await store.all()).length;
      await expect(
        kilo.recordOpeningStock({ productId: p.id, source: 'geskopro', lots: [lot(expiry)] }),
      ).rejects.toMatchObject({ code: 'bad_expiry_date' });
      expect((await store.all()).length).toBe(before);
    },
  );

  it('completing a waiting entry refuses it too, a leap day is accepted', async () => {
    const { kilo } = makeKilo();
    const p = await kilo.createProduct(product('P'));
    await kilo.recordOpeningStock({
      productId: p.id,
      source: 'geskopro',
      lots: [{ quantity: 5_000 }],
    });
    const [pending] = await kilo.queries.openingStockToComplete();
    const complete = (expiry: string) =>
      kilo.recordOpeningStock({
        productId: p.id,
        source: 'geskopro',
        pendingId: pending!.pendingId,
        lots: [lot(expiry)],
      });
    await expect(complete('2027-04-31')).rejects.toMatchObject({ code: 'bad_expiry_date' });
    expect((await complete('2028-02-29')).status).toBe('recorded');
  });

  it('an import plan refuses it', async () => {
    const { kilo, store } = makeKilo();
    const input: ImportInput = {
      source: 'geskopro',
      stock: [
        {
          file: 'stock.csv',
          line: 2,
          issues: [],
          name: 'P',
          quantity: 1_000,
          expiry: '2027-02-31',
        },
      ],
    };
    await expect(kilo.planImport(input)).rejects.toMatchObject({ code: 'bad_expiry_date' });
    expect(await store.all()).toEqual([]);
  });
});

/** Every order in which the three devices' logs can reach a fourth one. */
async function inEveryOrder<T>(devices: Device[], read: (state: KiloState) => T): Promise<T[]> {
  const logs = await Promise.all(devices.map((d) => d.store.all()));
  const interleaved = permutations(logs).map((order) => order.flat() as KiloEvent[]);
  return interleaved.map((events) => read(KiloState.rebuild(events)));
}

describe('F4: an item code resolves to the earliest claim', () => {
  it('three devices, every arrival order', async () => {
    const a = device('A', 0);
    const p = await a.kilo.createProduct(product('P'));
    const q = await a.kilo.createProduct(product('Q'));
    const b = device('B', 100);
    const c = device('C', 200);
    await pull(b, a);
    await pull(c, a);
    await a.kilo.assignItemCode(p.id, '12');
    await b.kilo.assignItemCode(q.id, '12');
    await c.kilo.assignItemCode(p.id, '12');

    const owners = await inEveryOrder([a, b, c], (s) => s.productByItemCode.get('12'));
    expect(owners).toEqual(owners.map(() => p.id));
    await sync(a, b, c);
    for (const d of [a, b, c, a, b]) {
      await sync(a, b, c);
      expect((await d.kilo.queries.productByItemCode('12'))?.id).toBe(p.id);
    }
  });
});

describe('F7: a waiting opening stock completed on two devices', () => {
  async function completedTwice() {
    const a = device('A', 0);
    const p = await a.kilo.createProduct(product('Sel'));
    await a.kilo.recordOpeningStock({
      productId: p.id,
      source: 'geskopro',
      lots: [{ quantity: 5_000 }],
    });
    const b = device('B', 100);
    await pull(b, a);
    for (const d of [a, b]) {
      const [pending] = await d.kilo.queries.openingStockToComplete();
      await d.kilo.recordOpeningStock({
        productId: p.id,
        source: 'geskopro',
        pendingId: pending!.pendingId,
        lots: [{ ...lot('2027-06-30'), lotNumber: `LOT-${d.id}` }],
      });
      expect(await d.kilo.queries.openingConflicts()).toEqual([]);
    }
    await sync(a, b);
    return { a, b, p };
  }

  it('is listed on every device and nothing is removed', async () => {
    const { a, b, p } = await completedTwice();
    for (const d of [a, b]) {
      const [found, ...rest] = await d.kilo.queries.openingConflicts();
      expect(rest).toEqual([]);
      expect(found).toMatchObject({
        productId: p.id,
        productName: 'Sel',
        source: 'geskopro',
        lots: [
          { lotNumber: 'LOT-A', quantity: 5_000, deviceId: 'A' },
          { lotNumber: 'LOT-B', quantity: 5_000, deviceId: 'B' },
        ],
        devices: ['A', 'B'],
      });
      expect((await d.kilo.state()).stockByProduct.get(p.id)).toBe(10_000);
    }
  });

  it('two lots entered at once on one device are not a conflict', async () => {
    const { kilo } = makeKilo();
    const p = await kilo.createProduct(product('P'));
    await kilo.recordOpeningStock({
      productId: p.id,
      source: 'geskopro',
      lots: [lot('2027-01-01'), { ...lot('2027-02-01'), lotNumber: 'L2' }],
    });
    expect(await kilo.queries.openingConflicts()).toEqual([]);
  });

  it('the same opening stock entered directly on two devices is listed', async () => {
    const a = device('A', 0);
    const p = await a.kilo.createProduct(product('P'));
    const b = device('B', 100);
    await pull(b, a);
    for (const d of [a, b])
      await d.kilo.recordOpeningStock({
        productId: p.id,
        source: 'geskopro',
        lots: [lot('2027-01-01')],
      });
    await sync(a, b);
    expect(await a.kilo.queries.openingConflicts()).toHaveLength(1);
  });
});

describe('F9: a correction made with a clock behind still takes effect', () => {
  async function linked() {
    const a = device('A', 1_000);
    const supplier = await a.kilo.createSupplier({ name: 'S1' });
    const make = async (name: string) => {
      const p = await a.kilo.createProduct(product(name));
      const sp = await a.kilo.createSupplierProduct({
        supplierId: supplier.id,
        productId: p.id,
        ...reference,
      });
      return { ...p, sp: sp.id };
    };
    const p = await make('P');
    const q = await make('Q');
    await a.kilo.linkCode({ raw: 'QR-1', supplierId: supplier.id, productId: p.id });
    const move = (d: Device, to: string) =>
      d.kilo.reassignCode({ raw: 'QR-1', supplierId: supplier.id, productId: to });
    const owner = async (d: Device) => {
      const delivery = await d.kilo.openDelivery({
        supplierId: supplier.id,
        number: 'x',
        date: '2026-01-05',
      });
      const { match } = await d.kilo.scan(delivery.id, 'QR-1');
      return match.step === 'alias' ? match.productId : match.step;
    };
    return { a, p, q, move, owner };
  }

  it('after the first link', async () => {
    const { a, q, move, owner } = await linked();
    const late = device('L', 0);
    await pull(late, a);
    await move(late, q.id);
    expect(await owner(late)).toBe(q.id);
    expect(await late.kilo.queries.duplicateCodes()).toEqual([]);
    await pull(a, late);
    expect(await owner(a)).toBe(q.id);
    expect(await a.kilo.queries.duplicateCodes()).toEqual([]);
  });

  it('after a previous correction', async () => {
    const { a, p, q, move, owner } = await linked();
    await move(a, q.id);
    const late = device('L', 0);
    await pull(late, a);
    await move(late, p.id);
    expect(await owner(late)).toBe(p.id);
    await pull(a, late);
    expect(await owner(a)).toBe(p.id);
    expect((await a.kilo.state()).invalidEvents).toEqual([]);
  });
});

describe('a reassignment to a reference of another supplier', () => {
  it('counts for nothing', async () => {
    const { kilo, store } = makeKilo();
    const one = await kilo.createSupplier({ name: 'S1' });
    const two = await kilo.createSupplier({ name: 'S2' });
    const p = await kilo.createProduct(product('P'));
    const q = await kilo.createProduct(product('Q'));
    const make = (productId: string) =>
      kilo.createSupplierProduct({ supplierId: one.id, productId, ...reference });
    const spP = await make(p.id);
    const spQ = await make(q.id);
    await kilo.addCodeAlias({ rawCode: 'QR-1', codeType: 'QR', supplierProductId: spP.id });
    await store.appendMany([
      {
        type: 'code_alias.reassigned',
        actor: 'u1',
        payload: {
          supplierId: two.id,
          key: 'QR-1',
          fromSupplierProductId: spP.id,
          toSupplierProductId: spQ.id,
          reason: null,
        },
      },
    ]);
    const fresh = createKilo({ store, clock: () => '2026-01-05T09:00:00.000Z', actor: 'u1' });
    const d = await fresh.openDelivery({ supplierId: one.id, number: 'x', date: '2026-01-05' });
    expect((await fresh.scan(d.id, 'QR-1')).match).toMatchObject({
      step: 'alias',
      productId: p.id,
    });
    expect((await fresh.state()).invalidEvents).toEqual([]);
  });
});
