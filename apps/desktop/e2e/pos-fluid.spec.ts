import { expect, test, type Page } from '@playwright/test';
import {
  createSupplier,
  openDelivery,
  packagedEan13,
  receive,
  setStoreName,
  signInAsManager,
  openCatalogue,
} from './helpers';

// K-POS-032: the catalogue grid fills its width at 1280 and 1920 px (no empty band on the right).
const nav = (page: Page, name: string) =>
  page
    .getByRole('navigation')
    .getByRole('button', { name: new RegExp(`^\\d*\\s*${name}\\s*\\d*$`) })
    .click();

for (const [w, h] of [
  [1280, 800],
  [1920, 1080],
] as const) {
  test(`POS catalogue tiles fill the width at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.route(/openfoodfacts\.org/, (route) => route.abort());
    await page.goto('/?sim=1#/reception');
    await signInAsManager(page);
    await setStoreName(page);
    await page.getByRole('navigation').getByRole('button', { name: 'Réception' }).click();
    await createSupplier(page);
    await openDelivery(page, 'BL-FLUID-1');
    await receive(page, packagedEan13);
    await page.getByRole('button', { name: 'Valider la réception' }).click();
    await expect(page.getByText(/lots? créés?/)).toBeVisible();
    await nav(page, 'Prix');
    await page.getByRole('button', { name: 'Saisie manuelle et étiquettes' }).click();
    await page
      .getByRole('button', { name: /^Modifier le prix de/ })
      .first()
      .click();
    await page.getByLabel(/Prix TTC/).fill('3,10');
    await page.getByRole('button', { name: /Enregistrer 3,10/ }).click();
    await nav(page, 'Vente');
    await openCatalogue(page);
    const grid = page.getByTestId('catalogue-grid');
    await expect(grid).toBeVisible();
    await grid.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/k-pos-032/catalogue-${w}x${h}.png` });
    // Auto-fill tracks of 1fr: the tracks and their gaps cover the whole grid width.
    const { cols, width, gap, min } = await grid.evaluate((el) => {
      const cs = getComputedStyle(el);
      const cols = cs.gridTemplateColumns.split(' ').map(parseFloat);
      return {
        cols,
        width: el.getBoundingClientRect().width,
        gap: parseFloat(cs.columnGap),
        min: Math.min(...cols),
      };
    });
    const covered = cols.reduce((a, b) => a + b, 0) + gap * (cols.length - 1);
    expect(Math.abs(width - covered)).toBeLessThan(2);
    expect(min).toBeGreaterThanOrEqual(176);
    expect(cols.length).toBeGreaterThan(w >= 1920 ? 5 : 2);
  });
}
