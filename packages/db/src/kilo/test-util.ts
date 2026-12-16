import type { AuditOptions, EventDraft, Signer, UserRole } from '@kilo/core';
import { MemoryEventStore } from '../memory-store.js';
import { createKilo, type Kilo } from './commands.js';

export function makeKilo(opts: { clock?: () => string; role?: UserRole } = {}): {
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
    role: opts.role ?? 'manager',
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

/** A Kilo with a movable clock, a role and a device id, for POS tests. */
export function makePos(
  opts: {
    role?: UserRole;
    deviceId?: string;
    start?: string;
    store?: MemoryEventStore;
    signer?: Signer;
    auditVerifier?: AuditOptions['makeVerifier'];
  } = {},
) {
  let n = 0;
  let t = 0;
  const deviceId = opts.deviceId ?? 'D';
  const store =
    opts.store ??
    new MemoryEventStore({
      storeId: 'S',
      deviceId,
      now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, 0) + t++).toISOString(),
      newId: () => `${deviceId}-ev${++n}`,
    });
  const ctl = { now: opts.start ?? '2026-01-05T09:00:00.000Z' };
  let k = 0;
  const kilo = createKilo({
    store,
    clock: () => ctl.now,
    actor: 'u1',
    role: opts.role ?? 'manager',
    deviceId,
    newId: () => `${deviceId}-id${++k}`,
    ...(opts.signer ? { signer: opts.signer } : {}),
    ...(opts.auditVerifier ? { auditVerifier: opts.auditVerifier } : {}),
  });
  return { kilo, store, ctl };
}

/** Product, lot and stock written straight as events (ids are caller-chosen). */
export function catalogueEvents(spec: {
  products: {
    id: string;
    kind: 'packaged' | 'produce' | 'bulk';
    unit: 'kg' | 'piece';
    vatBps: number;
    category?: string;
    name?: string;
  }[];
  lots: { id: string; productId: string; expiry: string | null; receivedAt: string; qty: number }[];
  prices?: { id: string; productId: string; unitPriceMicros: number; from: string }[];
}): EventDraft[] {
  const actor = 'seed';
  // A store name is required to sell: seed one with the catalogue.
  const d: EventDraft[] = [
    { type: 'settings.changed', actor, payload: { key: 'store.name', value: 'Boutique test' } },
  ];
  for (const p of spec.products)
    d.push({
      type: 'product.created',
      actor,
      payload: {
        product: {
          id: p.id,
          name: p.name ?? p.id,
          category: p.category ?? 'cat',
          kind: p.kind,
          saleUnit: p.unit,
          vatBps: p.vatBps as never,
          allergens: [],
          defaultOrigin: null,
          dlcKind: 'none',
        },
      },
    });
  for (const l of spec.lots) {
    d.push({
      type: 'lot.created',
      actor,
      payload: {
        lot: {
          id: l.id,
          productId: l.productId,
          supplierProductId: 'sp',
          lotNumber: l.id,
          internal: false,
          expiry: l.expiry,
          expiryKind: l.expiry ? 'DDM' : 'none',
          origin: null,
          receivedAt: l.receivedAt,
          deliveryId: null,
        },
      },
    });
    d.push({
      type: 'stock.moved',
      actor,
      payload: {
        lotId: l.id,
        productId: l.productId,
        quantity: l.qty as never,
        reason: 'reception',
        refId: null,
      },
    });
  }
  for (const pr of spec.prices ?? []) {
    d.push({
      type: 'price.proposed',
      actor,
      payload: {
        proposalId: `prop-${pr.id}`,
        productId: pr.productId,
        costMicros: 0 as never,
        priceTtcMicros: pr.unitPriceMicros as never,
        unitPriceMicros: pr.unitPriceMicros as never,
        origin: 'manual',
      },
    });
    d.push({
      type: 'price.validated',
      actor,
      payload: {
        proposalId: `prop-${pr.id}`,
        snapshotId: pr.id,
        productId: pr.productId,
        validFrom: pr.from,
      },
    });
  }
  return d;
}
