import { act, configure, fireEvent, render } from '@testing-library/react';
import { createKilo, MemoryEventStore, type Kilo, type ProductLookup } from '@kilo/db';
import type { User } from '@kilo/core';
import { vi } from 'vitest';
import { App } from '../App';

/**
 * K-PLT-071: findBy and waitFor default to 1 s, which is shorter than a legitimate wait when the
 * suite is CPU-loaded (scan -> async code resolution -> printed-label lookup -> draft update, or
 * a store projection rebuild). The state awaited is unchanged and assertions are not loosened;
 * only the ceiling moves, kept under the 15 s test timeout so a real failure still reports as a
 * missing element rather than a timeout.
 */
configure({ asyncUtilTimeout: 8000 });

export const CLOCK = () => '2026-01-05T09:00:00.000Z';

export function makeStore(): MemoryEventStore {
  return new MemoryEventStore({ storeId: 's', deviceId: 'd' });
}

/** A second Kilo over the same store: seeds data the way another session would. */
export function seedKilo(store: MemoryEventStore): Kilo {
  return createKilo({ store, clock: CLOCK, actor: 'seed' });
}

/** Tests never reach Open Food Facts: the default lookup reports it unreachable. */
const OFFLINE: ProductLookup = {
  lookup: async () => ({ status: 'unavailable', reason: 'offline' }),
};

export const MANAGER: User = { id: 'u-manager', name: 'Gérant', role: 'manager' };

/** Renders the app with a user already signed in (defaults to a manager). */
export function renderApp(
  store: MemoryEventStore,
  route: string,
  lookup: ProductLookup = OFFLINE,
  user: User | undefined = MANAGER,
) {
  window.location.hash = `#/${route}`;
  return render(<App store={store} lookup={lookup} clock={CLOCK} initialUser={user} />);
}

const GS = '\x1d';

/**
 * Types a code like a HID scanner: every character back to back, then Enter.
 *
 * useScanner splits bursts on the wall clock (characters more than 50 ms apart are separate
 * bursts). On a CPU-loaded machine a pause inside this loop longer than 50 ms makes the scan
 * silently drop (K-PLT-071). A real scanner is not subject to that, so the clock is held still
 * for the duration of the burst: the 50 ms rule itself is covered by useScanner's own tests.
 */
export function burst(code: string, target: Element = document.body): void {
  const now = Date.now();
  const spy = vi.spyOn(Date, 'now').mockReturnValue(now);
  try {
    act(() => {
      for (const ch of code) {
        if (ch === GS) fireEvent.keyDown(target, { key: ']', code: 'BracketRight', ctrlKey: true });
        else fireEvent.keyDown(target, { key: ch });
      }
      fireEvent.keyDown(target, { key: 'Enter' });
    });
  } finally {
    spy.mockRestore();
  }
}

export const GTIN_A = '3017620422003';
export const GTIN_A14 = '03017620422003';

/** GS1-128 element string: GTIN, expiry (YYMMDD) and lot. */
export const gs1 = (gtin14: string, yymmdd: string, lot: string) =>
  `01${gtin14}17${yymmdd}10${lot}`;

export async function seedCatalogue(kilo: Kilo) {
  const supplier = await kilo.createSupplier({ name: 'Terres du Sud' });
  const other = await kilo.createSupplier({ name: 'Bio Plaine' });
  const packaged = await kilo.createProduct({
    name: 'Lentilles vertes 500 g',
    category: 'Épicerie',
    kind: 'packaged',
    saleUnit: 'piece',
    vatBps: 550,
    allergens: [],
  });
  const sp = await kilo.createSupplierProduct({
    supplierId: supplier.id,
    productId: packaged.id,
    gtin: GTIN_A,
    packSizeUnits: 12_000,
    purchasePriceHtMicros: 12_500_000,
  });
  return { supplier, other, packaged, sp };
}
