import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { MANAGER_NAME, MANAGER_PIN, pressPin, setStoreName } from './helpers';
import {
  ADMIN_URL,
  TEST_URL,
  adminDatabases,
  buildServer,
  exposeServer,
  issuePairingCode,
  startServer,
  type RunningServer,
} from './server';

// K-PLT-118: the manager edits the online store from Gestion > Boutique en ligne, and the public
// storefront endpoint of a real Kilo server returns what was published (docs/plans/m8-storefront.md).

const READY_MS = 30_000;
const STORE = 'store-m8';
const SHOTS = resolve(process.cwd(), 'test-results/k-plt-118');
// 1x1 half-transparent PNG: the page redraws it in a canvas, keeps the alpha (WebP), then uploads
// it with the device token.
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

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
async function seedProducts(page: Page): Promise<Record<string, string>> {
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

async function pairAndSignIn(page: Page, serverUrl: string, code: string) {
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

interface PublicStorefront {
  store: { name: string; address: string; phone: string; hours: string; pickupInfo: string };
  products: {
    id: string;
    name: string;
    description: string;
    imageId?: string;
    priceTtcMicros: number;
  }[];
  banners: { title: string; text: string }[];
  offers: {
    kind: string;
    title: string;
    priceTtcMicros?: number;
    regularPriceTtcMicros?: number;
  }[];
}

test.describe('K-PLT-118: Gestion > Boutique en ligne against a real server', () => {
  let server: RunningServer;
  const dbs = ADMIN_URL ? adminDatabases() : undefined;

  test.beforeAll(async () => {
    buildServer();
    const database = dbs ? dbs.create(`kilo_e2e_m8_${Date.now().toString(36)}`) : TEST_URL;
    server = await startServer(database ? { KILO_DATABASE_URL: database } : {});
    mkdirSync(SHOTS, { recursive: true });
  });
  test.afterAll(async () => {
    await server?.stop();
    dbs?.dropAll();
  });

  /** The public storefront, or null while the store has no events on the server yet (404). */
  const publicStorefront = async (): Promise<PublicStorefront | null> => {
    const res = await fetch(`${server.url}/v1/public/storefront`);
    return res.status === 200 ? ((await res.json()) as PublicStorefront) : null;
  };

  test('the manager publishes a product, edits it, creates a banner and a basket; the public storefront returns them', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    await exposeServer(context, server.url);
    const page = await context.newPage();
    await page.route(/openfoodfacts\.org/, (route) => route.abort());
    await page.goto('/?sim=1#/sale');
    await pairAndSignIn(page, server.url, await issuePairingCode(server, STORE, 'register-m8'));
    await setStoreName(page);
    await seedProducts(page);

    // Gestion > Boutique en ligne > Produits
    await page
      .getByRole('navigation')
      .getByRole('button', { name: 'Gestion', exact: true })
      .click();
    await page.getByRole('button', { name: 'Boutique en ligne', exact: true }).click();
    const products = page.getByTestId('storefront-products');
    await expect(products).toBeVisible();

    // Publish both products: the switch confirms under itself.
    const lentilles = products.getByRole('switch', { name: 'Publier Lentilles vertes 500 g' });
    await lentilles.click();
    await expect(products.getByText('Publié en ligne')).toBeVisible();
    await products.getByRole('switch', { name: 'Publier Pommes Gala' }).click();
    await expect(lentilles).toHaveAttribute('aria-checked', 'true');
    // What the customer sees: price and availability, read-only.
    const row = products.getByRole('row', { name: /Lentilles vertes 500 g/ });
    await expect(row).toContainText('2,50');
    await expect(row).toContainText('En stock');

    // Edit the description and upload a photo (resized in the page, sent with the device token).
    await products.getByRole('button', { name: 'Modifier Lentilles vertes 500 g' }).click();
    const editor = page.getByTestId('product-editor');
    await editor.getByLabel('Description').fill('Lentilles vertes du Puy, cuisson 20 minutes.');
    await editor.getByTestId('image-file').locator('input[type=file]').setInputFiles({
      name: 'lentilles.png',
      mimeType: 'image/png',
      buffer: PNG_1X1,
    });
    await expect(editor.getByText('Photo envoyée. Enregistrez pour la publier.')).toBeVisible({
      timeout: 20_000,
    });
    await editor.getByRole('button', { name: 'Enregistrer la fiche' }).click();
    await expect(editor.getByText('Fiche de « Lentilles vertes 500 g » enregistrée')).toBeVisible();
    await editor.getByRole('button', { name: 'Fermer', exact: true }).click();
    await page.screenshot({ path: `${SHOTS}/produits.png` });

    // Bannières
    await page.getByRole('button', { name: 'Bannières', exact: true }).click();
    await page.getByRole('button', { name: 'Nouvelle bannière' }).first().click();
    const banner = page.getByTestId('banner-editor');
    await banner.getByLabel('Titre', { exact: true }).fill('Fête des lentilles');
    await banner.getByLabel('Texte').fill('Moins 10 % toute la semaine');
    await banner.getByRole('button', { name: 'Enregistrer la bannière' }).click();
    await expect(page.getByText('Bannière « Fête des lentilles » enregistrée')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/bannieres.png` });

    // Offres: a basket of 3 lentilles and 500 g of apples
    await page.getByRole('button', { name: 'Offres', exact: true }).click();
    await expect(page.getByTestId('provisional-m8d7')).toBeVisible();
    await page.getByRole('button', { name: 'Nouvelle offre' }).first().click();
    const offer = page.getByTestId('offer-editor');
    await offer.getByLabel('Titre', { exact: true }).fill('Panier du marché');
    await offer.getByLabel('Ajouter un produit').selectOption({ label: 'Lentilles vertes 500 g' });
    await offer.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await offer.getByLabel('Quantité de Lentilles vertes 500 g').fill('3');
    await offer.getByLabel('Ajouter un produit').selectOption({ label: 'Pommes Gala' });
    await offer.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await offer.getByLabel('Quantité de Pommes Gala').fill('500');
    await expect(offer.getByText('9,00')).toBeVisible(); // 3 x 2,50 + 0,5 kg x 3,00
    await offer.getByLabel('Prix du panier TTC').fill('7,50');
    await page.screenshot({ path: `${SHOTS}/offres.png` });
    await offer.getByRole('button', { name: 'Enregistrer l’offre' }).click();
    await expect(page.getByText('Offre « Panier du marché » enregistrée')).toBeVisible();

    // Retrait
    await page.getByRole('button', { name: 'Retrait', exact: true }).click();
    const pickup = page.getByTestId('storefront-pickup');
    await pickup.getByLabel('Adresse').fill('12 rue des Halles, Lyon');
    await pickup.getByLabel('Horaires d’ouverture').fill('Mar-Sam 9h-19h');
    await pickup.getByRole('button', { name: 'Enregistrer les informations' }).click();
    await expect(page.getByText('Informations de retrait enregistrées')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/retrait.png` });

    // Aperçu
    await page.getByRole('button', { name: 'Aperçu', exact: true }).click();
    await expect(page.getByTestId('storefront-url')).toHaveValue(`${server.url}/boutique/`);
    await page.screenshot({ path: `${SHOTS}/apercu.png` });

    // The events sync to the server on their own; the public endpoint then returns the content.
    await expect
      .poll(
        async () => {
          const s = await publicStorefront();
          return s
            ? [s.products.length, s.banners.length, s.offers.length, s.store.address !== '']
            : null;
        },
        { timeout: 90_000, intervals: [1000] },
      )
      .toEqual([2, 1, 1, true]);
    const s = (await publicStorefront())!;
    const lent = s.products.find((p) => p.name === 'Lentilles vertes 500 g')!;
    expect(lent.description).toBe('Lentilles vertes du Puy, cuisson 20 minutes.');
    expect(lent.priceTtcMicros).toBe(2_500_000);
    expect(lent.imageId).toBeTruthy();
    expect(s.banners[0]).toMatchObject({
      title: 'Fête des lentilles',
      text: 'Moins 10 % toute la semaine',
    });
    expect(s.offers[0]).toMatchObject({
      kind: 'basket',
      title: 'Panier du marché',
      priceTtcMicros: 7_500_000,
      regularPriceTtcMicros: 9_000_000,
    });
    expect(s.store).toMatchObject({ address: '12 rue des Halles, Lyon', hours: 'Mar-Sam 9h-19h' });
    // The photo is served publicly as the WebP the page produced, still transparent.
    const img = await fetch(`${server.url}/v1/public/images/${lent.imageId}`);
    expect(img.status).toBe(200);
    expect(img.headers.get('content-type')).toBe('image/webp');
    const alpha = await page.evaluate(
      async (bytes) => {
        const bmp = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        const canvas = document.createElement('canvas');
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(bmp, 0, 0);
        return ctx.getImageData(0, 0, 1, 1).data[3]!;
      },
      [...new Uint8Array(await img.arrayBuffer())],
    );
    expect(alpha).toBeLessThan(255);
    await context.close();
  });
});
