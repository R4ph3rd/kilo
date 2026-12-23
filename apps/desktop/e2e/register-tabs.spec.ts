import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  createSupplier,
  openDelivery,
  packagedEan13,
  receive,
  setStoreName,
  signInAsManager,
} from './helpers';
import { seed } from './register';
import { loadSalesDay, seedEvents } from './sales-day';

// K-PLT-126 (item 11): switching the Registre tabs moves nothing (TopBar, trial badge, tab control).
// The short viewport makes the register tab scroll while the upward tab does not, which is what used
// to shift the layout (the page scrollbar appearing and disappearing).

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('element not laid out');
  return b;
};

async function positions(page: Page) {
  // Compare at the top of the page: a scroll offset is not a layout shift.
  await page.evaluate(() => window.scrollTo(0, 0));
  return {
    badge: await box(page.getByTestId('trial-badge')),
    tabs: await box(page.getByRole('group', { name: 'Mode de recherche' })),
    header: await box(page.getByRole('banner')),
  };
}

test('K-PLT-126: switching Registre tabs keeps the TopBar, badge and tab control in place', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/?sim=1#/reception');
  await signInAsManager(page);
  await setStoreName(page);
  await page.getByRole('navigation').getByRole('button', { name: 'Réception' }).click();
  await createSupplier(page);
  await openDelivery(page, 'BL-REG-TABS');
  await receive(page, packagedEan13);
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText(/lots? créés?/)).toBeVisible();

  // Force the « Magasin d'essai » badge without loading a dataset.
  await page.waitForFunction(
    () => !!(window as never as { __kiloTest?: { kilo: unknown } }).__kiloTest?.kilo,
  );
  await page.evaluate(() =>
    (
      window as never as {
        __kiloTest: { kilo: { setSetting(k: string, v: string): Promise<unknown> } };
      }
    ).__kiloTest.kilo.setSetting('store.trial', 'test'),
  );
  await expect(page.getByTestId('trial-badge')).toBeVisible();

  await page.getByRole('navigation').getByRole('button', { name: 'Registre' }).click();
  await expect(page.getByRole('group', { name: 'Mode de recherche' })).toBeVisible();
  const before = await positions(page);

  await page.getByRole('button', { name: 'Recherche montante' }).click();
  await expect(page.getByLabel('Jour de vente')).toBeVisible();
  const upward = await positions(page);
  expect(upward).toEqual(before);

  await page
    .getByRole('group', { name: 'Mode de recherche' })
    .getByRole('button', { name: 'Registre', exact: true })
    .click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  expect(await positions(page)).toEqual(before);
});

// K-PLT-133 (review F4): at the reference 1280x800 the Registre never scrolls sideways; the long
// text columns (Fournisseur, Produit) wrap, the date and quantity columns are never cut.
test('K-PLT-133: the Registre table does not overflow sideways at 1280x800', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/?sim=1#/sale');
  await signInAsManager(page);
  await setStoreName(page);
  await seed(page, seedEvents(loadSalesDay()));
  await page.getByRole('navigation').getByRole('button', { name: 'Registre' }).click();
  const table = page.locator('.kl-table').first();
  await expect(table.locator('tbody tr').first()).toBeVisible();
  const m = await table.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  expect(m.sw).toBeLessThanOrEqual(m.cw);
  const parent = await table.evaluate((el) => ({
    sw: el.parentElement!.scrollWidth,
    cw: el.parentElement!.clientWidth,
  }));
  expect(parent.sw).toBeLessThanOrEqual(parent.cw);
});
