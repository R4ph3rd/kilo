import { MemoryEventStore } from '../memory-store.js';
import { createKilo, type Kilo } from './commands.js';

export function makeKilo(opts: { clock?: () => string } = {}): {
  kilo: Kilo;
  store: MemoryEventStore;
} {
  let n = 0;
  let t = 0;
  const store = new MemoryEventStore({
    storeId: 'S',
    deviceId: 'D',
    now: () => new Date(Date.UTC(2026, 0, 1, 8, 0, t++)).toISOString(),
    newId: () => `ev${++n}`,
  });
  let k = 0;
  const kilo = createKilo({
    store,
    clock: opts.clock ?? (() => '2026-01-05T09:00:00.000Z'),
    actor: 'u1',
    newId: () => `id${++k}`,
  });
  return { kilo, store };
}

/** Supplier, a packaged product (valid GTIN) and a produce product with their supplier references. */
export async function seedCatalogue(kilo: Kilo) {
  const supplier = await kilo.createSupplier({ name: 'Terres du Sud', siret: '12345678901234' });
  const packaged = await kilo.createProduct({
    name: 'Lentilles vertes 500 g',
    category: 'Épicerie',
    kind: 'packaged',
    saleUnit: 'piece',
    vatBps: 550,
    allergens: [],
  });
  const produce = await kilo.createProduct({
    name: 'Tomates grappe',
    category: 'Fruits et légumes',
    kind: 'produce',
    saleUnit: 'kg',
    vatBps: 550,
    allergens: [],
    defaultOrigin: 'FR',
  });
  const bulk = await kilo.createProduct({
    name: 'Riz basmati vrac',
    category: 'Vrac',
    kind: 'bulk',
    saleUnit: 'kg',
    vatBps: 550,
    allergens: [],
  });
  const spPackaged = await kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: packaged.id,
    gtin: '3017620422003',
    packSizeUnits: 12_000,
    purchasePriceHtMicros: 1_000_000,
  });
  const spProduce = await kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: produce.id,
    supplierCode: 'TOM',
    packSizeGrams: 6_000,
    purchasePriceHtMicros: 2_000_000,
  });
  const spBulk = await kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: bulk.id,
    packSizeGrams: 25_000,
    purchasePriceHtMicros: 40_000_000,
  });
  return { supplier, packaged, produce, bulk, spPackaged, spProduce, spBulk };
}
