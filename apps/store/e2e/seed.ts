// A small online store for tests, written by a real till (`@kilo/db`) and synced to a server.
// Used by the unit flows (in-process app) and the Playwright scenarios (server process).
import { createKilo } from '../../../packages/db/src/kilo/index';
import { catalogueEvents } from '../../../packages/db/src/kilo/test-util';
import { MemoryEventStore } from '../../../packages/db/src/memory-store';
import { SyncEngine } from '../../../packages/db/src/sync/engine';
import type { SyncTransport } from '../../../packages/db/src/sync/transport';

export const SEED_STORE = 'S';
export const SEED_DEVICE = 'A';

export async function seedStore(transport: SyncTransport, opts: { orders?: boolean } = {}) {
  const past = '2026-01-01T00:00:00.000Z';
  const later = new Date(Date.now() + 90 * 24 * 3600_000).toISOString();
  const store = new MemoryEventStore({ storeId: SEED_STORE, deviceId: SEED_DEVICE });
  const engine = new SyncEngine({
    store,
    transport,
    storeId: SEED_STORE,
    deviceId: SEED_DEVICE,
    intervalMs: 1000,
  });
  const kilo = createKilo({
    store,
    clock: () => new Date().toISOString(),
    actor: 'u1',
    role: 'manager',
    deviceId: SEED_DEVICE,
  });
  const lot = (id: string, productId: string, qty: number) => ({
    id,
    productId,
    expiry: later.slice(0, 10),
    receivedAt: past,
    qty,
  });
  const price = (id: string, productId: string, unitPriceMicros: number) => ({
    id,
    productId,
    unitPriceMicros,
    from: past,
  });
  await store.appendMany(
    catalogueEvents({
      products: [
        {
          id: 'tom',
          kind: 'produce',
          unit: 'kg',
          vatBps: 550,
          category: 'Fruits et légumes',
          name: 'Tomates grappe',
        },
        {
          id: 'len',
          kind: 'bulk',
          unit: 'kg',
          vatBps: 550,
          category: 'Vrac',
          name: 'Lentilles vertes en vrac',
        },
        {
          id: 'miel',
          kind: 'packaged',
          unit: 'piece',
          vatBps: 550,
          category: 'Épicerie',
          name: 'Miel de printemps 500 g',
        },
      ],
      lots: [lot('l1', 'tom', 90_000), lot('l2', 'len', 90_000), lot('l3', 'miel', 90_000)],
      prices: [
        price('s1', 'tom', 4_200_000),
        price('s2', 'len', 5_600_000),
        price('s3', 'miel', 7_900_000),
      ],
    }),
  );
  for (const productId of ['tom', 'len', 'miel'])
    await kilo.saveProductOnline({ productId, published: true, featured: true });
  await kilo.saveOffer({
    kind: 'basket',
    title: 'Panier du jour',
    items: [{ productId: 'miel', quantity: 1000 }],
    priceTtcMicros: 7_000_000,
    validFrom: past,
    validTo: later,
  });
  await kilo.savePickupInfo({
    storeName: 'Boutique Essai',
    address: '1 place du Marché\n00000 Ville-Essai',
    phone: '00 00 00 00 00',
    hours: 'Lun-Dim 7h-23h',
    pickupInstructions: 'Présentez votre numéro de commande à la caisse.',
  });
  await kilo.saveOrderSettings({
    enabled: opts.orders !== false,
    slotMinutes: 60,
    minPrepMinutes: 60,
    maxDaysAhead: 2,
    openingHours: Object.fromEntries(
      Array.from({ length: 7 }, (_, d) => [String(d), ['07:00', '23:00'] as [string, string]]),
    ),
  });
  const status = await engine.syncNow();
  if (status.error || status.rejected) throw new Error(`seed sync failed: ${status.error}`);
}
