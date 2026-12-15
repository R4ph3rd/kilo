import { expect, test } from '@playwright/test';

test('page title is Kilo', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Kilo');
});
