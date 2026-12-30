import { expect, test, type Locator, type Page } from '@playwright/test';
import { launchWithCamera, type CameraBrowser, type Symbol } from './camera';
import { events } from './register';
import { createSupplier, SYNC_ORIGIN } from './helpers';

/**
 * K-PLT-155: the phone reads real symbols through the camera, offline. A first receipt creates or
 * links the four codes, a second one recognises each of them without creating anything.
 */
const STORE = 'store-scan';
const SETUP = `kilo-setup:1?url=${encodeURIComponent(SYNC_ORIGIN)}&code=ABCD2345&store=${STORE}`;

const EAN: Symbol = { format: 'EAN13', text: '4006381333931' };
const SUPPLIER_QR: Symbol = { format: 'QRCode', text: 'FOURN-QR-7781' };
const ARTICLE: Symbol = { format: 'Code128', text: 'ART-99-551' };
const gs1 = (lot: string): Symbol => ({
  format: 'Code128',
  gs1: true,
  text: `(01)03017620422003(17)271231(10)${lot}`,
});

/** A server that pairs the phone and refuses everything else: the scenario runs offline. */
async function mockPairing(cam: CameraBrowser) {
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  };
  await cam.context.route(`${SYNC_ORIGIN}/**`, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (new URL(req.url()).pathname !== '/pair') return route.abort('internetdisconnected');
    return route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({
        storeId: STORE,
        deviceId: 'mobile-scan-e2e',
        token: 'e2e-token',
        role: 'mobile',
      }),
    });
  });
  await cam.page.route(/openfoodfacts\.org/, (route) => route.abort());
}

/** Pairs the phone by showing the setup QR to the camera, then cuts the network. */
async function pairByCamera(cam: CameraBrowser) {
  const { page, context } = cam;
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>)['Capacitor'] = {};
  });
  await mockPairing(cam);
  await page.goto('/?sim=1#/reception');
  await expect(page.getByTestId('mobile-scan')).toBeVisible({ timeout: 30_000 });
  await cam.show({ format: 'QRCode', text: SETUP });
  await page.getByRole('button', { name: 'Scanner le QR de configuration' }).click();
  await expect(page.getByRole('button', { name: 'Ouvrir la réception' })).toBeVisible({
    timeout: 30_000,
  });
  await context.setOffline(true);
}

async function openDelivery(page: Page, number: string) {
  await page.getByLabel('Fournisseur', { exact: true }).selectOption('Terres du Sud');
  await page.getByLabel('N° du bon de livraison').fill(number);
  await page.getByRole('button', { name: 'Ouvrir la réception' }).click();
  await expect(page.getByRole('button', { name: 'Scanner avec la caméra' })).toBeVisible();
}

/** Opens the camera on a symbol and returns the overlay once the code is read. */
async function cameraScan(cam: CameraBrowser, symbol: Symbol, status: string): Promise<Locator> {
  await cam.show(symbol);
  await cam.page.getByRole('button', { name: 'Scanner avec la caméra' }).click();
  const overlay = cam.page.getByTestId('receiving-camera');
  await expect(overlay.getByText(status).first()).toBeVisible({ timeout: 20_000 });
  return overlay;
}

const closeCamera = (overlay: Locator) =>
  overlay.getByRole('button', { name: 'Fermer la caméra' }).click();

async function fillSheet(
  page: Page,
  sheet: { name: string; kind: 'Préemballé' | 'Fruits et légumes'; size: string; origin?: string },
) {
  const form = page.getByTestId('product-form');
  await form.getByLabel('Nom du produit').fill(sheet.name);
  await form.getByRole('button', { name: sheet.kind, exact: true }).click();
  await form.getByLabel(/Poids du colis|Pièces par colis/).fill(sheet.size);
  await form.getByLabel('Prix d’achat du colis HT').fill('12,50');
  await form.getByLabel('Aucun allergène').check();
  if (sheet.origin) await form.getByLabel('Origine').fill(sheet.origin);
  await form.getByRole('button', { name: 'Créer le produit' }).click();
}

const confirmLine = (page: Page) =>
  page.getByTestId('line-editor').getByRole('button', { name: 'Confirmer la ligne' }).click();

const productsCreated = async (page: Page) =>
  (await events(page)).filter((e) => e.type === 'product.created').length;

test('phone camera: codes are created or linked offline, then recognised at the next receipt', async () => {
  test.setTimeout(180_000);
  const cam = await launchWithCamera({ width: 390, height: 780 });
  const { page } = cam;
  const cards = page.locator('.kl-rcard');
  const editor = page.getByTestId('line-editor');
  const form = page.getByTestId('product-form');
  const apples = cards.filter({ hasText: 'Pommes' });
  try {
    await pairByCamera(cam);
    await createSupplier(page);
    await openDelivery(page, 'BL-SCAN-1');

    // Unknown EAN: a sheet, then a line of produce.
    let overlay = await cameraScan(cam, EAN, 'Code inconnu');
    await overlay.getByRole('button', { name: 'Créer la fiche' }).click();
    await fillSheet(page, { name: 'Pommes', kind: 'Fruits et légumes', size: '10' });
    await editor.getByLabel('Origine').fill('France');
    await confirmLine(page);
    await expect(cards).toHaveCount(1);

    // Unknown supplier QR: a new sheet.
    overlay = await cameraScan(cam, SUPPLIER_QR, 'Code inconnu');
    await overlay.getByRole('button', { name: 'Créer la fiche' }).click();
    await fillSheet(page, { name: 'Confiture', kind: 'Préemballé', size: '6' });
    await editor.getByLabel('N° de lot').fill('LOT-Q');
    await editor.getByLabel('DLC / DDM').fill('31/12/2027');
    await confirmLine(page);
    await expect(cards).toHaveCount(2);

    // Unknown supplier article code, linked to an existing product.
    overlay = await cameraScan(cam, ARTICLE, 'Code inconnu');
    await overlay.getByRole('button', { name: 'Associer à un produit existant' }).click();
    const search = page.getByTestId('name-search');
    await search.getByPlaceholder('Nom du produit').fill('Pommes');
    await search.getByRole('button', { name: /^Pommes/ }).click();
    await expect(form).toHaveCount(0);
    await editor.getByLabel('Origine').fill('France');
    await confirmLine(page);
    await expect(cards).toHaveCount(3);

    // GS1-128: lot and date come from the code. A hand scanner meanwhile writes in no field.
    overlay = await cameraScan(cam, gs1('LOT42'), 'Code inconnu');
    await overlay.getByRole('button', { name: 'Créer la fiche' }).click();
    await fillSheet(page, { name: 'Compote', kind: 'Préemballé', size: '6' });
    await expect(editor.getByLabel('N° de lot')).toHaveValue('LOT42');
    await expect(editor.getByLabel('DLC / DDM')).toHaveValue('31/12/2027');
    await editor.getByLabel('N° de lot').focus();
    await page.keyboard.type(EAN.text);
    await page.keyboard.press('Enter');
    await expect(editor.getByLabel('N° de lot')).toHaveValue('LOT42');
    await expect(page.getByTestId('held-codes')).toContainText(EAN.text);
    await page.getByRole('button', { name: 'Ignorer ce code' }).click();
    await confirmLine(page);
    await expect(cards).toHaveCount(4);

    await page.getByRole('button', { name: 'Valider la réception' }).click();
    await expect(page.getByText(/lots? créés?/)).toBeVisible();
    expect(await productsCreated(page)).toBe(3);

    // Second receipt: nothing is unknown any more.
    await openDelivery(page, 'BL-SCAN-2');
    overlay = await cameraScan(cam, ARTICLE, 'Code reconnu');
    await expect(overlay.getByText('Pommes').first()).toBeVisible();
    await closeCamera(overlay);
    await expect(apples).toHaveCount(1);

    // « Ce n'est pas le bon produit »: the article code moves to a new product, with its line.
    await apples.getByRole('button', { name: /^Modifier/ }).click();
    await page.getByRole('button', { name: 'Ce n’est pas le bon produit' }).click();
    await search.getByPlaceholder('Nom du produit').fill('Poires');
    await search.getByRole('button', { name: 'Créer la fiche « Poires »' }).click();
    await fillSheet(page, {
      name: 'Poires',
      kind: 'Fruits et légumes',
      size: '8',
      origin: 'France',
    });
    await editor.getByRole('button', { name: 'Enregistrer la ligne' }).click();
    await expect(editor).toHaveCount(0);
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText('Poires');
    overlay = await cameraScan(cam, ARTICLE, 'Code reconnu');
    await expect(overlay.getByText('Poires').first()).toBeVisible();
    await expect(overlay.getByText('Colis : 2')).toBeVisible();
    await closeCamera(overlay);

    // A known EAN adds its line at once; the same code again is one pack more, which is undone.
    overlay = await cameraScan(cam, EAN, 'Code reconnu');
    await expect(overlay.getByText('Colis : 1')).toBeVisible();
    await closeCamera(overlay);
    await expect(apples).toHaveCount(1);
    await expect(cards).toHaveCount(2);
    await expect(editor).toHaveCount(0);
    overlay = await cameraScan(cam, EAN, 'Code reconnu');
    await expect(overlay.getByText('Colis : 2')).toBeVisible();
    await overlay.getByRole('button', { name: 'Annuler le dernier colis' }).click();
    await closeCamera(overlay);
    await expect(cards).toHaveCount(2);
    await expect(apples).toContainText(/Colis\s*1(?!\d)/);

    // The supplier QR carries no lot: the product is recognised, the line asks for the rest.
    overlay = await cameraScan(cam, SUPPLIER_QR, 'Code reconnu');
    await overlay.getByRole('button', { name: 'Compléter la ligne' }).click();
    await expect(form).toHaveCount(0);
    await expect(editor).toContainText('Confiture');
    await editor.getByLabel('N° de lot').fill('LOT-Q2');
    await editor.getByLabel('DLC / DDM').fill('31/12/2027');
    await confirmLine(page);
    await expect(cards).toHaveCount(3);

    // GS1-128 of a known product with another lot: a line with no typing at all.
    overlay = await cameraScan(cam, gs1('LOT77'), 'Code reconnu');
    await expect(overlay.getByText(/lot LOT77/)).toBeVisible();
    await closeCamera(overlay);
    await expect(editor).toHaveCount(0);
    await expect(cards).toHaveCount(4);
    await expect(cards.filter({ hasText: 'LOT77' })).toContainText('31/12/2027');

    await page.getByRole('button', { name: 'Valider la réception' }).click();
    await expect(page.getByText(/lots? créés?/)).toBeVisible();
    await expect(page.getByText('Réceptions à synchroniser : 2')).toBeVisible();
    // Only « Poires », created on purpose, was added by the second receipt.
    expect(await productsCreated(page)).toBe(4);
  } finally {
    await cam.browser.close();
  }
});
