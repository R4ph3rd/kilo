import { expect, test } from '@playwright/test';
import {
  confirmLine,
  createSupplier,
  openDelivery,
  parcels,
  receive,
  scanParcel,
  signInAsManager,
} from './helpers';

test('receive 20 parcels by scanner, validate, find them in the register, then recognise them', async ({
  page,
}) => {
  // Open Food Facts is unreachable on purpose: unknown codes fall through to manual creation.
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/#/reception');
  await signInAsManager(page);

  // A supplier is created inline: the app starts empty.
  await createSupplier(page);

  const started = Date.now();
  await openDelivery(page, 'BL-E2E-1');
  let created = 0;
  for (const p of parcels) if (await receive(page, p)) created++;
  expect(created).toBeGreaterThan(0);
  await expect(page.locator('caption', { hasText: 'Lignes de la réception (20)' })).toBeVisible();
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText('20 lots créés, 20 étiquettes en file')).toBeVisible();
  const elapsedMs = Date.now() - started;
  console.log(`receiving: 20 parcels entered and validated in ${(elapsedMs / 1000).toFixed(1)} s`);
  expect(elapsedMs).toBeLessThan(5 * 60 * 1000);

  await page.getByRole('navigation').getByRole('button', { name: 'Registre' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(20);

  // Second delivery: every code is now an alias, no product is created.
  await page.getByRole('navigation').getByRole('button', { name: 'Réception' }).click();
  await openDelivery(page, 'BL-E2E-2');
  for (const p of parcels) {
    // Known codes: a complete one is a line at once, the others open the prefilled line.
    const outcome = await scanParcel(page, p.raw_code);
    expect(outcome).not.toBe('form');
    if (outcome === 'editor') {
      await expect(page.getByTestId('line-editor').getByText('Code connu')).toBeVisible();
      await confirmLine(page, p.kind === 'packaged');
    }
  }
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText('20 lots créés, 20 étiquettes en file')).toBeVisible();

  await page.getByRole('navigation').getByRole('button', { name: 'Registre' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(40);
});

test('K-RCV-010: the delivery detail shows every figure without sideways scrolling at 1280 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/#/reception');
  await signInAsManager(page);
  await createSupplier(page);
  await openDelivery(page, 'BL-E2E-D');
  for (const p of parcels.slice(0, 3)) await receive(page, p);
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText(/lots? créés?/)).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Réception' }).click();
  await page.getByRole('button', { name: 'Détail' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/^Lot : /).first()).toBeVisible();
  await expect(dialog.getByRole('columnheader', { name: 'Prix' })).toBeVisible();
  const overflow = await dialog
    .locator('.kl-table')
    .evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'test-results/k-rcv-010/delivery-detail-1280.png' });
});
