import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createSupplier, SYNC_ORIGIN } from './helpers';

/**
 * K-RCV-013 and K-RCV-016: the whole phone path (pairing, deliveries, supplier, scan, new sheet,
 * line, removal, validation, logout) with nothing scrolling sideways at 360 and 390 px.
 */
const executablePath = process.env['PW_CHROMIUM_PATH'];
test.use({
  permissions: ['camera'],
  launchOptions: {
    ...(executablePath ? { executablePath } : {}),
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

const STORE = 'store-phone';
const QR = `kilo-setup:1?url=${encodeURIComponent(SYNC_ORIGIN)}&code=ABCD2345&store=${STORE}`;
const EAN = '4006381333931';
const OTHER_EAN = '3017620422003';
/** GS1-128 of the second product: GTIN, date and lot. */
const COMPLETE = `01030176204220031727123110LOT42`;

/** A server that pairs the phone, then stays unreachable: everything after runs offline. */
async function mockPairing(context: BrowserContext) {
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  };
  await context.route(`${SYNC_ORIGIN}/**`, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (new URL(req.url()).pathname !== '/pair') return route.abort('internetdisconnected');
    return route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({
        storeId: STORE,
        deviceId: 'mobile-e2e',
        token: 'e2e-token',
        role: 'mobile',
      }),
    });
  });
}

/** Elements past the right edge, outside the containers allowed to scroll (R-R2). */
async function expectNoOverflow(page: Page, step: string) {
  const wide = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const out: string[] = [];
    if (document.documentElement.scrollWidth > width) out.push('document');
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (el.closest('.kl-nav, .kl-table, .kl-tabs')) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 1 && r.height > 1 && (r.right > width + 0.5 || r.left < -0.5))
        out.push(`${el.tagName}.${String(el.getAttribute('class'))} ${Math.round(r.right)}`);
    }
    for (const box of document.querySelectorAll<HTMLElement>('.kl-scanov__body, .kl-dialog'))
      if (box.scrollWidth > box.clientWidth) out.push(`inner ${box.className}`);
    return out.slice(0, 8);
  });
  expect(wide, `overflow at step « ${step} »`).toEqual([]);
}

for (const width of [360, 390]) {
  test(`phone receiving path at ${width} px`, async ({ page, context }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height: 780 });
    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>)['Capacitor'] = {};
    });
    await mockPairing(context);
    await page.route(/openfoodfacts\.org/, (route) => route.abort());

    let n = 0;
    const step = async (name: string) => {
      await expectNoOverflow(page, name);
      if (width === 390) {
        const file = `${String(++n).padStart(2, '0')}-${name}.png`;
        const dir = process.env['KILO_SHOTS'] ?? 'test-results/k-rcv-016';
        await page.screenshot({ path: `${dir}/${file}` });
      }
    };
    const scanField = page.getByLabel('Code scanné');
    const type = async (code: string) => {
      await scanField.fill(code);
      await scanField.press('Enter');
    };
    const editor = page.getByTestId('line-editor');
    const cards = page.locator('.kl-rcard');
    const confirm = () => editor.getByRole('button', { name: 'Confirmer la ligne' }).click();

    await page.goto('/#/reception');
    await expect(page.getByTestId('mobile-scan')).toBeVisible({ timeout: 30_000 });
    await step('pairing');
    await page.getByLabel('Texte de configuration').fill(QR);
    await page.getByLabel('Texte de configuration').press('Enter');
    await expect(page.getByRole('button', { name: 'Ouvrir la réception' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByTestId('rcv-new-product')).toHaveCount(0);
    await step('deliveries-empty');
    await page.getByRole('button', { name: 'Nouveau fournisseur' }).click();
    await step('new-supplier');
    await page.getByRole('button', { name: 'Nouveau fournisseur' }).click();
    await createSupplier(page);
    await page.getByLabel('Fournisseur', { exact: true }).selectOption('Terres du Sud');
    await page.getByLabel('N° du bon de livraison').fill('BL-TELEPHONE-2026-000123');
    await page.getByRole('button', { name: 'Ouvrir la réception' }).click();
    await expect(scanField).toBeVisible();
    await step('workspace');

    await page.getByRole('button', { name: 'Scanner avec la caméra' }).click();
    await expect(page.getByTestId('receiving-camera')).toBeVisible();
    await step('camera');
    await page.getByRole('button', { name: 'Saisir le code' }).click();

    // Unknown code: new sheet, then a line of produce that asks for its origin.
    await type(EAN);
    const form = page.getByTestId('product-form');
    await expect(form).toBeVisible();
    await step('new-sheet');
    await form.getByLabel('Nom du produit').fill('Pommes reinettes du Limousin en cagette');
    await form.getByRole('button', { name: 'Fruits et légumes', exact: true }).click();
    await form.getByLabel(/Poids du colis|Pièces par colis/).fill('10');
    await form.getByLabel('Prix d’achat du colis HT').fill('12,50');
    await form.getByLabel('Aucun allergène').check();
    await form.getByRole('button', { name: 'Créer le produit' }).click();
    await expect(editor).toBeVisible();
    await step('line');
    await confirm();
    await expect(editor.getByText(/obligatoire pour les fruits et légumes/)).toBeVisible();
    await step('line-origin-asked');
    await editor.getByLabel('Origine').fill('France');
    await confirm();
    await expect(cards).toHaveCount(1);
    await step('lines-cards');

    // A second product, packaged: lot and date typed by hand.
    await type(OTHER_EAN);
    await expect(form).toBeVisible();
    await form.getByLabel('Nom du produit').fill('Poires');
    await form.getByLabel(/Poids du colis|Pièces par colis/).fill('6');
    await form.getByLabel('Prix d’achat du colis HT').fill('9,00');
    await form.getByLabel('Aucun allergène').check();
    await form.getByRole('button', { name: 'Créer le produit' }).click();
    await editor.getByLabel('N° de lot').fill('LOT-1');
    await editor.getByLabel('DLC / DDM').fill('31/12/2027');
    // K-RCV-017: a hand scanner while a field has focus writes no code in it.
    await editor.getByLabel('N° de lot').focus();
    await page.keyboard.type(EAN);
    await page.keyboard.press('Enter');
    await expect(editor.getByLabel('N° de lot')).toHaveValue('LOT-1');
    await expect(page.getByTestId('held-codes')).toContainText(EAN);
    await step('held-code');
    await page.getByRole('button', { name: 'Ignorer ce code' }).click();
    await confirm();
    await expect(cards).toHaveCount(2);

    // A complete code is added at once; it can be undone or removed without a question.
    await type(COMPLETE);
    await expect(cards).toHaveCount(3);
    await expect(page.getByText(/^Ajouté : /)).toBeVisible();
    await step('added');
    await page.getByRole('button', { name: 'Annuler le dernier colis' }).click();
    await expect(cards).toHaveCount(2);
    await step('undone');
    await type(COMPLETE);
    await expect(cards).toHaveCount(3);
    await cards
      .filter({ hasText: 'LOT42' })
      .getByRole('button', { name: /^Supprimer/ })
      .click();
    await expect(cards).toHaveCount(2);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await step('removed');

    // A line typed by hand is removed after a confirmation.
    await cards
      .filter({ hasText: 'Pommes' })
      .getByRole('button', { name: /^Supprimer/ })
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await step('remove-confirm');
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer la ligne' }).click();
    await expect(cards).toHaveCount(1);

    // The known code of the remaining line points to the wrong product.
    await cards.getByRole('button', { name: /^Modifier/ }).click();
    await step('edit-line');
    await page.getByRole('button', { name: 'Ce n’est pas le bon produit' }).click();
    const search = page.getByTestId('name-search');
    await search.getByPlaceholder('Nom du produit').fill('Pommes');
    await step('wrong-product-search');
    await search.getByRole('button', { name: /^Pommes/ }).click();
    await expect(editor.getByText(/^Pommes/)).toBeVisible();
    await step('wrong-product-line');
    await editor.getByLabel('Origine').fill('France');
    await editor.getByRole('button', { name: 'Enregistrer la ligne' }).click();
    await expect(cards).toContainText('Pommes');

    await page.getByRole('button', { name: 'Valider la réception' }).click();
    await expect(page.getByText(/lots? créés?/)).toBeVisible();
    await expect(page.getByText('Réceptions à synchroniser : 1')).toBeVisible();
    await step('validated');
    await page.getByRole('button', { name: 'Détail' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await step('delivery-detail');
    await page.getByRole('button', { name: 'Fermer', exact: true }).click();

    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(page.getByRole('dialog')).toContainText('non synchronisé');
    await step('unpair-confirm');
    await page.getByRole('button', { name: 'Désassocier', exact: true }).click();
    await expect(page.getByTestId('mobile-scan')).toBeVisible();
    await step('unpaired');
  });
}
