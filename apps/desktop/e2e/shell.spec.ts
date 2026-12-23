import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { setStoreName, signInAsManager } from './helpers';

const sections = [
  ['Vente', 'Aucun produit à vendre'],
  ['Retours', 'Aucun ticket'],
  ['Clôture Z', 'Clôture journalière (Z) · '],
  ['Réception', 'Aucune réception en cours'],
  ['Stock', 'Aucun stock à afficher'],
  ['Prix', 'Aucun produit'],
  ['Étiquettes', 'Aucune étiquette à imprimer'],
  ['Registre', 'Registre vide'],
  ['Conformité', 'Audit de la chaîne'],
] as const;

test('app loads with title Kilo', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Kilo');
});

test('each nav item shows its section', async ({ page }) => {
  await page.goto('/');
  await signInAsManager(page);
  // The till stays closed until the store name is set (guided setup).
  await setStoreName(page);
  for (const [nav, heading] of sections) {
    await page.getByRole('navigation').getByRole('button', { name: nav }).click();
    // The till shows one zone at a time: the empty catalogue is in the Catalogue tab.
    if (nav === 'Vente') await page.getByRole('tab', { name: 'Catalogue' }).click();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  }
  await page.getByRole('navigation').getByRole('button', { name: 'Réglages' }).click();
  await expect(page.getByRole('button', { name: 'Ouvrir le design system' })).toBeVisible();
  await expect(page.getByTestId('dynamic-settings')).toHaveCount(0);
  // Gestion hosts the dynamic register settings and the discount presets.
  await page.getByRole('navigation').getByRole('button', { name: 'Gestion' }).click();
  await expect(page.getByTestId('dynamic-settings')).toBeVisible();
  await expect(page.getByTestId('discount-presets')).toBeVisible();
  await expect(page.getByText('Anti-gaspi')).toBeVisible();
});

test('storybook is served by the full web build', async ({ request }) => {
  test.skip(
    !existsSync('dist/storybook'),
    'dist/storybook absent: run build:web:full to check /storybook/',
  );
  const res = await request.get('/storybook/index.html');
  expect(res.status()).toBe(200);
});
