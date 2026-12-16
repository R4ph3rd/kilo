import { act, render } from '@testing-library/react';
import { grams } from '@kilo/core';
import {
  createKilo,
  MemoryDraftStore,
  MemoryEventStore,
  MemoryTicketPrinter,
  SimulatedDrawer,
  SimulatedScale,
  type Kilo,
} from '@kilo/db';
import type { User } from '@kilo/core';
import { App } from '../App';
import { CLOCK, GTIN_A, MANAGER, makeStore } from './helpers';

export const CASHIER: User = { id: 'u-cashier', name: 'Caissier', role: 'cashier' };

/** A Kilo with the manager role over the store, to seed catalogue, prices and sales. */
export function managerKilo(store: MemoryEventStore, actor = 'seed'): Kilo {
  return createKilo({ store, clock: CLOCK, actor, role: 'manager' });
}

export interface PosSeed {
  lentilles: string;
  tomates: string;
  riz: string;
}

/** Lentilles (piece, stocked, 2,50 EUR), Tomates (kg, stocked, 4,00 EUR/kg), Riz (bulk, no stock, 6,00 EUR/kg). */
export async function seedPos(kilo: Kilo, storeName = 'Épicerie du Marché'): Promise<PosSeed> {
  const supplier = await kilo.createSupplier({ name: 'Terres du Sud' });
  const mk = (
    name: string,
    kind: 'packaged' | 'produce' | 'bulk',
    saleUnit: 'kg' | 'piece',
    category: string,
  ) =>
    kilo.createProduct({
      name,
      category,
      kind,
      saleUnit,
      vatBps: 550,
      allergens: [],
      defaultOrigin: 'France',
    });
  const lent = await mk('Lentilles vertes 500 g', 'packaged', 'piece', 'Épicerie');
  const tom = await mk('Tomates grappe', 'produce', 'kg', 'Légumes');
  const riz = await mk('Riz basmati', 'bulk', 'kg', 'Vrac');
  const spL = await kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: lent.id,
    gtin: GTIN_A,
    packSizeUnits: 12_000,
    purchasePriceHtMicros: 12_500_000,
  });
  const spT = await kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: tom.id,
    packSizeGrams: 10_000,
    purchasePriceHtMicros: 20_000_000,
  });
  const d = await kilo.openDelivery({
    supplierId: supplier.id,
    number: 'BL-P',
    date: '2026-01-05',
  });
  await kilo.addLine(d.id, {
    supplierProductId: spL.id,
    packCount: 2,
    priceMicros: 12_500_000,
    lotNumber: 'L1',
    expiry: '2027-08-18',
    expiryKind: 'DLC',
    origin: 'FR',
  });
  await kilo.addLine(d.id, {
    supplierProductId: spT.id,
    packCount: 1,
    netWeightGrams: 10_000,
    priceMicros: 20_000_000,
    lotNumber: 'T1',
    expiry: '2027-08-18',
    expiryKind: 'DLC',
    origin: 'FR',
  });
  const res = await kilo.validateDelivery(d.id);
  if (!res.ok) throw new Error('seed delivery rejected');
  await kilo.setManualPrice(lent.id, 2_500_000);
  await kilo.setManualPrice(tom.id, 4_000_000);
  await kilo.setManualPrice(riz.id, 6_000_000);
  if (storeName !== '') await kilo.setSetting('store.name', storeName);
  return { lentilles: lent.id, tomates: tom.id, riz: riz.id };
}

export interface Rig {
  store: MemoryEventStore;
  kilo: Kilo;
  seed: PosSeed;
  scale: SimulatedScale;
  drawer: SimulatedDrawer;
  printer: MemoryTicketPrinter;
  drafts: MemoryDraftStore;
}

export async function makeRig(storeName?: string): Promise<Rig> {
  localStorage.clear();
  const store = makeStore();
  const kilo = managerKilo(store);
  const seed = await seedPos(kilo, storeName);
  return {
    store,
    kilo,
    seed,
    scale: new SimulatedScale(),
    drawer: new SimulatedDrawer(),
    printer: new MemoryTicketPrinter(),
    drafts: new MemoryDraftStore(),
  };
}

export function renderPos(rig: Rig, route: string, user: User = MANAGER) {
  window.location.hash = `#/${route}`;
  return render(
    <App
      store={rig.store}
      clock={CLOCK}
      initialUser={user}
      device={rig.store.deviceId}
      devices={{ scale: rig.scale, drawer: rig.drawer, printer: rig.printer }}
      drafts={rig.drafts}
      lookup={{ lookup: async () => ({ status: 'unavailable', reason: 'offline' }) }}
    />,
  );
}

/** Puts a stable weight on the simulated scale. */
export function weigh(rig: Rig, g: number, stable = true) {
  act(() => {
    rig.scale.setWeight(grams(g));
    if (stable) rig.scale.settle();
    else rig.scale.unsettle();
  });
}
