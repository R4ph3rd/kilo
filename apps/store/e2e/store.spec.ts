import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { THEME_PRESETS } from '../../../packages/design-system/src/theme/presets';

const SHOTS = 'test-results/k-plt-122';
// Generated pictures of the demo data (`lib/demo.ts`, asserted by App.images.test.tsx).
const AI_PRODUCT_CARD = 'product-card-p-lentilles';
const AI_OFFER_CARD = 'offer-card-o-panier-legumes';
const AI_LABEL = /Image IA|Image générée par IA/;
const DEMO = '/?demo=1';

test.use({ reducedMotion: 'reduce' });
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
  // The modal drawer hides the rest of the page from role queries.
  await expect(
    page.getByRole('button', { name: /^Panier, 2 articles/, includeHidden: true }),
  ).toBeVisible();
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

test('landing: hero with CTA above the fold, sections', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(DEMO);
  const cta = page.getByRole('button', { name: 'Découvrir la boutique' });
  await expect(cta).toBeVisible();
  const box = await cta.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(812);
  await expect(page.getByText('Vrac, Local, De saison')).toHaveCount(0);
  await expect(page.getByText('Nouveau : préparez votre panier en ligne')).toBeVisible();
  await expect(page.getByText(/commandez en ligne/i)).toHaveCount(0);
  await expect(page.getByText('Nos rayons')).toBeVisible();
  await expect(page.getByText('Préparez ici, retirez en magasin')).toBeVisible();
  await noHorizontalOverflow(page);
  await page.screenshot({ path: `${SHOTS}/landing-fold-375.png` });
  await loadAll(page);
  await page.screenshot({ path: `${SHOTS}/landing-full-375.png`, fullPage: true });
  await cta.click();
  await expect(page.getByText('Offres et paniers en cours')).toBeInViewport();
});

test('landing screenshots at 1280 and product page at both sizes', async ({ page }) => {
  const sizes: [number, number][] = [
    [1280, 800],
    [375, 812],
  ];
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(DEMO);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (w === 1280) {
      await page.screenshot({ path: `${SHOTS}/landing-fold-1280.png` });
      await loadAll(page);
      await page.screenshot({ path: `${SHOTS}/landing-full-1280.png`, fullPage: true });
    }
    await page.goto(`${DEMO}#/produit/p-pommes`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pommes Gala');
    await expect(page.locator('main img').first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/product-${w}.png`, fullPage: true });
  }
});

test('no AI label on any picture', async ({ page }) => {
  for (const hash of [
    '',
    '#/categorie/all',
    '#/produit/p-lentilles',
    '#/offre/o-panier-legumes',
    '#/panier',
  ]) {
    await page.goto(`${DEMO}${hash}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(AI_LABEL);
    await noHorizontalOverflow(page);
  }
});

test('the footer link opens Mentions légales with the AI picture sentence', async ({
  page,
}, testInfo) => {
  await page.goto(DEMO);
  const link = page.getByRole('contentinfo').getByRole('link', { name: 'Mentions légales' });
  const box = await link.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(48);
  await link.click();
  await expect(page).toHaveURL(/#\/mentions-legales$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mentions légales');
  await expect(page.getByText(/sont générées par intelligence artificielle/)).toBeVisible();
  await expect(page.getByRole('main')).toContainText('12 rue des Halles');
  await noHorizontalOverflow(page);
  await shot(page, 'legal', testInfo);
});

test('site.config.json is served beside the page and themes the shop', async ({ page }) => {
  const shipped = await page.request.get('/site/site.config.json');
  expect(shipped.ok()).toBe(true);
  const { sections } = (await shipped.json()) as { sections: unknown[] };
  await page.setViewportSize({ width: 360, height: 800 });
  for (const preset of ['epicerie-vrac', 'primeur', 'bio-nature'] as const) {
    await page.route('**/site/site.config.json', (route) =>
      route.fulfill({ json: { version: 1, theme: { preset }, sections } }),
    );
    await page.goto(DEMO);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Local');
    const brand = () =>
      page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand'));
    await expect.poll(brand).toBe(THEME_PRESETS[preset].theme.brand);
    await noHorizontalOverflow(page);
    await page.unroute('**/site/site.config.json');
  }
});

test('an invalid site file leaves the default shop, without an error panel', async ({ page }) => {
  await page.route('**/site/site.config.json', (route) => route.fulfill({ body: '{ oups' }));
  await page.goto(DEMO);
  await expect(page.getByText('Offres et paniers en cours')).toBeVisible();
  await expect(page.getByTestId('site-errors')).toHaveCount(0);
});

// Review storefront-ai round 1, F1: a blank band once opened under every picture of a row holding
// an AI-generated picture.
test('featured row keeps one small picture-to-name gap when a card has an AI image', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'rows of cards only exist at 1280 px');
  await page.goto(DEMO);
  await expect(page.getByText('Nos coups de cœur')).toBeVisible();
  const grid = page
    .locator('.kl-grid')
    .filter({ has: page.locator('[data-testid^="product-card-"]') });
  await expect(grid).toHaveCount(1);
  await expect(grid.getByTestId(AI_PRODUCT_CARD).locator('.kl-pimg img')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  // Measured in one pass, so a late layout change cannot skew one card against another.
  const cards = await grid.locator('[data-testid^="product-card-"]').evaluateAll((els) =>
    els.map((el) => ({
      id: el.getAttribute('data-testid'),
      top: Math.round(el.getBoundingClientRect().top),
      gap:
        el.querySelector('.kl-pcard__name')!.getBoundingClientRect().top -
        el.querySelector('.kl-pimg')!.getBoundingClientRect().bottom,
    })),
  );
  const aiCard = cards.find((c) => c.id === AI_PRODUCT_CARD);
  expect(aiCard).toBeDefined();
  const row = cards.filter((c) => c.top === aiCard!.top);
  // The AI card needs neighbours, or the comparison proves nothing.
  expect(row.length).toBeGreaterThan(1);
  const gaps = row.map((c) => c.gap);
  const detail = JSON.stringify(row);
  expect(Math.max(...gaps) - Math.min(...gaps), detail).toBeLessThanOrEqual(2);
  expect(Math.max(...gaps), detail).toBeLessThanOrEqual(24);
});

// Review storefront-ai round 2, F1: the same blank band in the row of offers.
test('offers row keeps one small picture-to-title gap when an offer has an AI image', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'rows of cards only exist at 1280 px');
  await page.goto(DEMO);
  await expect(page.getByText('Offres et paniers en cours')).toBeVisible();
  const grid = page
    .locator('.kl-grid')
    .filter({ has: page.locator('[data-testid^="offer-card-"]') });
  await expect(grid).toHaveCount(1);
  await expect(grid.getByTestId(AI_OFFER_CARD).locator('.kl-pimg img')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  // Measured in one pass, so a late layout change cannot skew one card against another.
  const cards = await grid.locator('[data-testid^="offer-card-"]').evaluateAll((els) =>
    els.map((el) => ({
      id: el.getAttribute('data-testid'),
      top: Math.round(el.getBoundingClientRect().top),
      gap:
        el.querySelector('.kl-offer__title')!.getBoundingClientRect().top -
        el.querySelector('.kl-pimg')!.getBoundingClientRect().bottom,
    })),
  );
  const aiCard = cards.find((c) => c.id === AI_OFFER_CARD);
  expect(aiCard).toBeDefined();
  const row = cards.filter((c) => c.top === aiCard!.top);
  // The AI offer needs neighbours, or the comparison proves nothing.
  expect(row.length).toBeGreaterThan(1);
  const gaps = row.map((c) => c.gap);
  const detail = JSON.stringify(row);
  expect(Math.max(...gaps) - Math.min(...gaps), detail).toBeLessThanOrEqual(2);
  expect(Math.max(...gaps), detail).toBeLessThanOrEqual(24);
});
