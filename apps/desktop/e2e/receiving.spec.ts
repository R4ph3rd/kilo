import { expect, test } from '@playwright/test';
import {
  confirmLine,
  createSupplier,
  openDelivery,
  parcels,
  receive,
  scan,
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
    await scan(page, p.raw_code);
    await expect(page.getByTestId('line-editor')).toBeVisible();
    await expect(page.getByTestId('product-form')).toHaveCount(0);
    await expect(page.getByTestId('line-editor').getByText('Code connu')).toBeVisible();
    await confirmLine(page, p.kind === 'packaged');
  }
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText('20 lots créés, 20 étiquettes en file')).toBeVisible();

  await page.getByRole('navigation').getByRole('button', { name: 'Registre' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(40);
});
