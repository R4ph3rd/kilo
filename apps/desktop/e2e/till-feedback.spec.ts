import { expect, test, type Page } from '@playwright/test';
import { setStoreName, signInAsManager } from './helpers';
import { nav, scanLine, seed, setLayout, swipeAction, ticketLines } from './register';
import { itemCodes, labelCode, loadSalesDay, seedEvents } from './sales-day';

// K-POS-033: till feedback. Screenshots of each item land in test-results/k-pos-033/.

const day = loadSalesDay();
const codes = itemCodes(day);
const BARQUETTE = codes.get('barquette-fraises')!;
const SHOTS = 'test-results/k-pos-033';

async function openTill(page: Page) {
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/?sim=1#/sale');
  await signInAsManager(page);
  await setStoreName(page);
  await seed(page, seedEvents(day));
  await setLayout(page, 'price');
  await expect(page.getByTestId('catalogue-grid')).toBeVisible();
}

for (const size of [
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
]) {
  test(`ticket of 30 lines keeps total and Encaisser on screen at ${size.width}x${size.height}`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(size);
    await openTill(page);
    for (let i = 1; i <= 30; i++) await scanLine(page, labelCode(BARQUETTE, 100 + i), i);
    await expect(ticketLines(page)).toHaveCount(30);
    expect(await page.locator('.kl-page').evaluate((el) => el.scrollTop)).toBe(0);
    await expect(page.getByRole('button', { name: /^Encaisser/ })).toBeInViewport();
    const panel = page.getByTestId('ticket-panel');
    const box = await panel.boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(size.height);
    await page.screenshot({ path: `${SHOTS}/ticket-30-lines-${size.width}.png` });

    if (size.width === 1280) {
      // Mouse drag reveals the two round buttons; no selection state, no per-line trash.
      const fg = panel.locator('.kl-swipe__fg').first();
      await fg.scrollIntoViewIfNeeded();
      const b = (await fg.boundingBox())!;
      await page.mouse.move(b.x + b.width - 20, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width - 60, b.y + b.height / 2, { steps: 5 });
      await page.screenshot({ path: `${SHOTS}/swipe-mid.png` });
      await page.mouse.move(b.x + 10, b.y + b.height / 2, { steps: 8 });
      await page.mouse.up();
      await expect(fg).toHaveAttribute('data-open', 'true');
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${SHOTS}/swipe-open.png` });
      await page.keyboard.press('Escape');
      await expect(fg).toHaveAttribute('data-open', 'false');
      await expect(page.getByRole('button', { name: 'Annuler la ligne' })).toHaveCount(0);
      // Keyboard path.
      await swipeAction(page, 1, 'Supprimer');
      await expect(panel.getByText('Annulée')).toHaveCount(1);
    }
  });
}

// K-POS-037: top bar and nav « Réglages » stay on screen on the till (layout of K-DSY-034), and
// the two setup banners stack with the normal gap (no reserved empty line between them).
test('top bar, « Réglages » and setup banners on the till at 1024x768', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openTill(page);
  await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeInViewport({ ratio: 1 });
  await expect(
    page.getByRole('navigation').getByRole('button', { name: 'Réglages', exact: true }),
  ).toBeInViewport({ ratio: 1 });
  const banner = (text: string) => page.locator('.kl-banner').filter({ hasText: text });
  const setup = (await banner('Configuration du magasin incomplète').boundingBox())!;
  const mentions = (await banner('Mentions légales manquantes').boundingBox())!;
  // One Stack gap (space-4, 16 px).
  expect(mentions.y - (setup.y + setup.height)).toBeLessThanOrEqual(17);
  await page.screenshot({ path: `${SHOTS}/till-1024.png` });
});

test('pin edit on then off: a tile tap adds a line again', async ({ page }) => {
  await openTill(page);
  const edit = page.getByTestId('pin-edit');
  await edit.click();
  await expect(edit).toHaveAttribute('aria-pressed', 'true');
  await edit.click();
  await expect(edit).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('tile-miel-pot').click();
  await expect(ticketLines(page)).toHaveCount(1);
  await page.waitForTimeout(500);
  await expect(page.locator('.kl-tile.is-selected, .kl-tile[aria-pressed="true"]')).toHaveCount(0);
});

test('weighing with bags, prices hover, bins, detail dialog, Gestion bags', async ({ page }) => {
  test.setTimeout(180_000);
  await openTill(page);
  await page.getByTestId('tile-riz-basmati').click();
  const oos = page.getByRole('dialog');
  if (await oos.isVisible()) await oos.getByRole('button', { name: 'Vendre' }).click();
  const weigh = page.getByTestId('weigh-panel');
  await expect(weigh).toBeVisible();
  await expect(weigh.getByRole('radio', { name: /Sac kraft/ })).toBeVisible();
  await expect(weigh.getByRole('radio', { name: /Sac plastique/ })).toBeVisible();
  await weigh.getByRole('radio', { name: /Sac kraft/ }).click();
  await page.screenshot({ path: `${SHOTS}/weighing-bags.png` });
  await weigh.getByRole('button', { name: 'Fermer la pesée' }).click();

  await nav(page, 'Prix');
  await page.getByRole('button', { name: 'Saisie manuelle et étiquettes' }).click();
  const row = page.getByRole('row', { name: /^Modifier le prix de/ }).first();
  const cell = row.locator('td').last();
  const cb = (await cell.boundingBox())!;
  await page.mouse.move(cb.x + cb.width - 5, cb.y + cb.height / 2);
  await page.screenshot({ path: `${SHOTS}/prices-hover.png` });

  await nav(page, 'Stock');
  await expect(page.getByText('Bacs de vrac')).toBeVisible();
  await page.getByText('Bacs de vrac').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/bins.png` });

  await nav(page, 'Registre');
  await page.getByRole('row').nth(1).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('.kl-dialog__body').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.screenshot({ path: `${SHOTS}/detail-dialog.png` });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await nav(page, 'Gestion');
  await expect(page.getByLabel('Sac kraft')).toBeVisible();
  await page.getByTestId('bag-tares').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/gestion-bags.png` });
});
