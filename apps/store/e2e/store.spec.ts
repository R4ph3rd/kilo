import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const SHOTS = 'test-results/k-plt-122';
const DEMO = '/?demo=1';

test.use({ reducedMotion: 'reduce', deviceScaleFactor: 1 });
test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

async function shot(page: Page, name: string, testInfo: { project: { name: string } }) {
  await page.screenshot({ path: `${SHOTS}/${name}-${testInfo.project.name}.png`, fullPage: true });
}

/** Photos load lazily: walk down the page so a full-page screenshot shows them. */
async function loadAll(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(500);
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('home shows banners, offers and featured products', async ({ page }, testInfo) => {
  await page.goto(DEMO);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Local');
  await expect(page.getByRole('group', { name: /Offres du moment|1 sur 3/ }).first()).toBeVisible();
  await expect(page.getByText('Offres et paniers en cours')).toBeVisible();
  await expect(page.getByTestId('offer-card-o-panier-legumes')).toBeVisible();
  await expect(page.getByText('Nos coups de cœur')).toBeVisible();
  await expect(page.getByTestId('product-card-p-miel')).toBeVisible();
  await expect(page.getByText('Retrouvez tout en rayon').first()).toBeVisible();
  // D10: banner photos are cut-outs shown whole, never cropped.
  await expect(page.getByRole('group', { name: '1 sur 3' }).locator('img')).toHaveCSS(
    'object-fit',
    'contain',
  );
  await noHorizontalOverflow(page);
  await shot(page, 'home', testInfo);
});

test('category navigation and search', async ({ page }, testInfo) => {
  await page.goto(DEMO);
  await page.getByTestId('category-tile-Fruits').click();
  await expect(page).toHaveURL(/#\/categorie\/Fruits/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fruits');
  await expect(page.getByTestId('product-card-p-pommes')).toBeVisible();
  await expect(page.getByTestId('product-card-p-lait')).toHaveCount(0);
  await noHorizontalOverflow(page);
  await shot(page, 'category', testInfo);

  await page.getByRole('searchbox').first().fill('CLEMENTINE');
  await expect(page.getByTestId('product-card-p-clementines')).toBeVisible();
  await page.getByRole('searchbox').first().fill('creme');
  await expect(page.getByText('Aucun produit trouvé')).toBeVisible();
});

test('product detail: weighed add, then cart persists after reload', async ({ page }, testInfo) => {
  await page.goto(`${DEMO}#/produit/p-lentilles`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lentilles vertes du Puy');
  await page.getByRole('button', { name: '1 kg' }).click();
  await expect(page.getByTestId('weight-estimate')).toContainText('≈');
  await expect(page.getByText('Prix au poids réel')).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter au panier' }).click();
  await expect(page.getByText('Ajouté au panier')).toBeVisible();
  await noHorizontalOverflow(page);
  await shot(page, 'product', testInfo);
  await page.reload();
  await page.getByRole('button', { name: /^Panier, 1 article/ }).click();
  await expect(page.getByTestId('cart-line-p:p-lentilles')).toBeVisible();
});

test('out of stock product cannot be added', async ({ page }) => {
  await page.goto(`${DEMO}#/produit/p-salade`);
  await expect(page.getByRole('button', { name: 'Indisponible' })).toBeDisabled();
});

test('offer basket adds one line, drawer updates and removes, Commander shows the notice', async ({
  page,
}, testInfo) => {
  await page.goto(`${DEMO}#/offre/o-panier-legumes`);
  await expect(
    page.getByText('Dans ce panier').or(page.getByText('1 kg de Carottes')),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter le panier' }).click();
  await expect(page.getByText('Panier ajouté')).toBeVisible();
  await page.getByRole('button', { name: /^Panier, 1 article/ }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByTestId('cart-line-o:o-panier-legumes')).toBeVisible();
  await drawer.getByRole('button', { name: 'Augmenter' }).first().click();
  await expect(page.getByRole('button', { name: /^Panier, 2 articles/ })).toBeVisible();
  await noHorizontalOverflow(page);
  await shot(page, 'cart', testInfo);
  await drawer.getByRole('button', { name: 'Commander' }).click();
  await expect(page.getByText(/Bientôt disponible : la commande en ligne/)).toBeVisible();
  await page.getByRole('button', { name: 'Fermer', exact: true }).click();
  await page.getByRole('button', { name: /^Panier, 2 articles/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Retirer' }).first().click();
  await expect(page.getByRole('dialog').getByText('Votre panier est vide')).toBeVisible();
});

test('Se connecter opens the notice', async ({ page }) => {
  await page.goto(DEMO);
  await page.getByRole('button', { name: 'Se connecter' }).first().click();
  await expect(page.getByText('Décision provisoire')).toBeVisible();
});

test('cart page has no horizontal overflow', async ({ page }, testInfo) => {
  await page.goto(`${DEMO}#/produit/p-lentilles`);
  await page.getByRole('button', { name: 'Ajouter au panier' }).click();
  await page.goto(`${DEMO}#/offre/o-panier-legumes`);
  await page.getByRole('button', { name: 'Ajouter le panier' }).click();
  await page.goto(`${DEMO}#/panier`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Votre panier');
  await expect(page.getByTestId('cart-line-p:p-lentilles')).toBeVisible();
  await noHorizontalOverflow(page);
  await shot(page, 'cart-page', testInfo);
});

test('footer lists the hours from Lundi', async ({ page }) => {
  await page.goto(DEMO);
  await expect(page.locator('footer dt').first()).toHaveText('Lun');
});

test('landing: hero with CTA above the fold, ticker, sections', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(DEMO);
  const cta = page.getByRole('button', { name: 'Découvrir la boutique' });
  await expect(cta).toBeVisible();
  const box = await cta.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  await expect(page.getByText('Vrac, Local, De saison')).toBeAttached();
  await expect(page.getByText('Nouveau : composez votre liste ici')).toBeVisible();
  await expect(page.getByText(/commandez en ligne/i)).toHaveCount(0);
  await expect(page.getByText('Nos rayons')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Composez votre liste ici, retrouvez tout en rayon' }),
  ).toBeVisible();
  // D2: nothing is sent to the store, so no copy promises a prepared order or a pickup.
  await expect(page.locator('body')).not.toContainText(/retir|retrait|nous vous attendons/i);
  await noHorizontalOverflow(page);
  await page.screenshot({ path: `${SHOTS}/landing-fold-390.png` });
  await expect(page.locator('.kl-plate img')).toHaveCount(3);
  await loadAll(page);
  await page.screenshot({ path: `${SHOTS}/landing-full-390.png`, fullPage: true });
  await cta.click();
  await expect(page.getByText('Offres et paniers en cours')).toBeInViewport();
});

test('landing screenshots at 1280 and product page at both sizes', async ({ page }) => {
  const sizes: [number, number][] = [
    [1280, 800],
    [390, 844],
  ];
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(DEMO);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Local');
    if (w === 1280) {
      // First paint: the hero cut-outs are already there, no polling on purpose.
      const plates = await page
        .locator('.kl-plate img')
        .evaluateAll((imgs) =>
          (imgs as HTMLImageElement[]).map((i) => i.complete && i.naturalWidth > 0),
        );
      expect(plates).toEqual([true, true, true]);
      // The bulk story never borrows a picture of fresh produce.
      await expect(page.locator('.kl-story').first().locator('img')).toHaveCount(0);
      await expect(page.locator('.kl-story__value').first()).toHaveText('9');
      await page.screenshot({ path: `${SHOTS}/landing-fold-1280.png` });
      await loadAll(page);
      await page.screenshot({ path: `${SHOTS}/landing-full-1280.png`, fullPage: true });
    }
    await page.goto(`${DEMO}#/produit/p-pommes`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pommes Gala');
    await expect(page.locator('main img').first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/product-photo-${w}.png`, fullPage: true });
    await page.goto(`${DEMO}#/produit/p-lentilles`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lentilles vertes du Puy');
    await expect(page.locator('main img')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/product-nophoto-${w}.png`, fullPage: true });
  }
});
