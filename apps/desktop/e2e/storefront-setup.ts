import { expect, test, type Page } from '@playwright/test';
import { MANAGER_NAME, MANAGER_PIN, pressPin } from './helpers';

/** Shared by the « Boutique en ligne » scenarios: a paired manager and two stocked products. */
const READY_MS = 30_000;

interface HookKilo {
  createSupplier(i: { name: string }): Promise<{ id: string }>;
  createProduct(i: Record<string, unknown>): Promise<{ id: string }>;
  createSupplierProduct(i: Record<string, unknown>): Promise<{ id: string }>;
  openDelivery(i: Record<string, unknown>): Promise<{ id: string }>;
  addLine(id: string, line: Record<string, unknown>): Promise<unknown>;
  validateDelivery(id: string): Promise<{ ok: boolean }>;
  setManualPrice(productId: string, micros: number): Promise<unknown>;
}
type HookWindow = Window & { __kiloTest?: { kilo: HookKilo | null } };

/** Two products with stock and a validated price, through the app's own commands. */
export async function seedProducts(page: Page): Promise<Record<string, string>> {
  await page.waitForFunction(() => !!(window as HookWindow).__kiloTest?.kilo);
  return page.evaluate(async () => {
    const k = (window as HookWindow).__kiloTest!.kilo!;
    const supplier = await k.createSupplier({ name: 'Fournisseur M8' });
    const delivery = await k.openDelivery({
      supplierId: supplier.id,
      number: 'BL-M8-1',
      date: new Date().toISOString().slice(0, 10),
    });
    const ids: Record<string, string> = {};
    const specs = [
      { key: 'lentilles', name: 'Lentilles vertes 500 g', kg: false, price: 2_500_000 },
      { key: 'pommes', name: 'Pommes Gala', kg: true, price: 3_000_000 },
    ];
    for (const p of specs) {
      const product = await k.createProduct({
        name: p.name,
        category: p.kg ? 'Fruits' : 'Épicerie',
        kind: p.kg ? 'produce' : 'packaged',
        saleUnit: p.kg ? 'kg' : 'piece',
        vatBps: 550,
        allergens: [],
        defaultOrigin: 'France',
        dlcKind: p.kg ? 'none' : 'DDM',
      });
      ids[p.key] = product.id;
      const sp = await k.createSupplierProduct({
        supplierId: supplier.id,
        productId: product.id,
        ...(p.kg ? { packSizeGrams: 10_000 } : { packSizeUnits: 12_000 }),
        purchasePriceHtMicros: 10_000_000,
      });
      await k.addLine(delivery.id, {
        supplierProductId: sp.id,
        packCount: 40,
        ...(p.kg ? { netWeightGrams: 400_000 } : {}),
        priceMicros: 10_000_000,
        lotNumber: `LOT-${p.key}`,
        expiry: '2027-08-18',
        expiryKind: p.kg ? 'DLC' : 'DDM',
        origin: 'FR',
      });
    }
    const res = await k.validateDelivery(delivery.id);
    if (!res.ok) throw new Error('seed delivery rejected');
    for (const p of specs) await k.setManualPrice(ids[p.key]!, p.price);
    return ids;
  });
}

export async function pairAndSignIn(page: Page, serverUrl: string, code: string) {
  const info = test.info();
  if (info.timeout > 0 && info.timeout < 120_000) info.setTimeout(120_000);
  const pairingCode = page.getByLabel('Code d’association');
  await expect(pairingCode).toBeVisible({ timeout: READY_MS });
  await page.getByLabel('Adresse du serveur').fill(serverUrl);
  await pairingCode.fill(code);
  await page.getByRole('button', { name: 'Associer cet appareil' }).click();
  const bootstrap = page.getByLabel('Nom du gérant');
  await expect(bootstrap).toBeVisible({ timeout: READY_MS });
  await bootstrap.fill(MANAGER_NAME);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await pressPin(page, MANAGER_PIN);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await pressPin(page, MANAGER_PIN);
  await page.getByRole('button', { name: 'Créer le compte' }).click();
  const userList = page.getByTestId('user-list');
  await expect(userList).toBeVisible({ timeout: READY_MS });
  await userList.getByRole('button', { name: new RegExp(MANAGER_NAME) }).click();
  await pressPin(page, MANAGER_PIN);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible({
    timeout: READY_MS,
  });
}
