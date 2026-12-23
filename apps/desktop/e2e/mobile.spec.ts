import { expect, test } from '@playwright/test';

// K-PLT-128: the phone app (Capacitor shell) is a scanner for receiving and a photo tool only.
const SERVER = 'https://sync.example.test';
const QR = `kilo-setup:1?url=${encodeURIComponent(SERVER)}&code=ABCD2345&store=store-1`;
const GRANT = { storeId: 'store-1', deviceId: 'mobile-e2e', token: 'mobile-token', role: 'mobile' };

test.use({ viewport: { width: 390, height: 844 } });

test('mobile app: pairing screen, then Réception and Photos produits only', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>)['Capacitor'] = {};
  });
  await page.route(`${SERVER}/**`, async (route) => {
    if (route.request().url().endsWith('/pair')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(GRANT),
      });
    } else {
      await route.abort();
    }
  });
  await page.goto('/');

  // Not paired: one pairing screen, no desktop navigation or installer.
  await expect(page.getByTestId('mobile-pairing')).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Installer le serveur/ })).toHaveCount(0);

  await page.getByLabel('Texte de configuration').fill(QR);
  await page.getByRole('button', { name: 'Configurer cet appareil' }).click();

  // Paired: two big tabs, logout, nothing else.
  await expect(page.getByTestId('mobile-shell')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Réception' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tab', { name: 'Photos produits' })).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
  for (const name of ['Vente', 'Clôture Z', 'Prix', 'Gestion', 'Réglages']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }

  await page.getByRole('tab', { name: 'Photos produits' }).click();
  await expect(page.getByTestId('mobile-photos')).toBeVisible();
  await expect(page.getByPlaceholder('Rechercher un produit')).toBeVisible();

  // Targets are at least 48 px tall (touch-first).
  const tab = await page.getByRole('tab', { name: 'Réception' }).boundingBox();
  expect(tab?.height ?? 0).toBeGreaterThanOrEqual(48);
});
