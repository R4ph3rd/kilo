import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const SHOTS = 'test-results/k-plt-119';
const DEMO = '/?demo=1';

test.use({ reducedMotion: 'reduce' });
test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

async function shot(page: Page, name: string, testInfo: { project: { name: string } }) {
  await page.screenshot({ path: `${SHOTS}/${name}-${testInfo.project.name}.png`, fullPage: true });
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('home shows banners, offers and featured products', async ({ page }, testInfo) => {
  await page.goto(DEMO);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Épicerie du Marché');
  await expect(page.getByRole('group', { name: /Offres du moment|1 sur 3/ }).first()).toBeVisible();
  await expect(page.getByText('Offres et paniers en cours')).toBeVisible();
  await expect(page.getByTestId('offer-card-o-panier-legumes')).toBeVisible();
  await expect(page.getByText('Nos coups de cœur')).toBeVisible();
  await expect(page.getByTestId('product-card-p-miel')).toBeVisible();
  await expect(page.getByText('Retrait en magasin').first()).toBeVisible();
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
  await page.getByRole('button', { name: 'Fermer' }).click();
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
  const days = await page.locator('footer dt').allTextContents();
  expect(days[0]).toBe('Lun');
});
