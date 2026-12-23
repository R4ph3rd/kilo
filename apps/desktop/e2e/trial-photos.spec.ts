import { expect, test } from '@playwright/test';
import { MANAGER_NAME, MANAGER_PIN, pressPin } from './helpers';
import {
  ADMIN_URL,
  TEST_URL,
  adminDatabases,
  buildServer,
  exposeServer,
  issuePairingCode,
  startServer,
  type RunningServer,
} from './server';

// K-PLT-125: after the greengrocer trial dataset is loaded on a paired manager device, the desktop
// sends the produce illustrations (throttled to 30 a minute) and the public storefront serves them.

const READY_MS = 30_000;

interface PublicStorefront {
  products: { id: string; name: string; imageId?: string }[];
}

test.describe('K-PLT-125: trial photos reach the public storefront', () => {
  let server: RunningServer;
  const dbs = ADMIN_URL ? adminDatabases() : undefined;

  test.beforeAll(async () => {
    buildServer();
    const database = dbs ? dbs.create(`kilo_e2e_m8p_${Date.now().toString(36)}`) : TEST_URL;
    server = await startServer(database ? { KILO_DATABASE_URL: database } : {});
  });
  test.afterAll(async () => {
    await server?.stop();
    dbs?.dropAll();
  });

  test('load the greengrocer trial store, let the photos upload, read them from the public API', async ({
    browser,
  }) => {
    test.setTimeout(900_000);
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    await exposeServer(context, server.url);
    const page = await context.newPage();
    await page.route(/openfoodfacts\.org/, (route) => route.abort());
    await page.goto('/?sim=1#/sale');

    const code = await issuePairingCode(server, 'store-m8p', 'register-m8p');
    const pairingCode = page.getByLabel('Code d’association');
    await expect(pairingCode).toBeVisible({ timeout: READY_MS });
    await page.getByLabel('Adresse du serveur').fill(server.url);
    await pairingCode.fill(code);
    await page.getByRole('button', { name: 'Associer cet appareil' }).click();
    await page.getByLabel('Nom du gérant').fill(MANAGER_NAME);
    await page.getByRole('button', { name: 'Continuer' }).click();
    await pressPin(page, MANAGER_PIN);
    await page.getByRole('button', { name: 'Continuer' }).click();
    await pressPin(page, MANAGER_PIN);
    await page.getByRole('button', { name: 'Créer le compte' }).click();
    const userList = page.getByTestId('user-list');
    await expect(userList).toBeVisible({ timeout: READY_MS });
    await userList.getByRole('button', { name: new RegExp(MANAGER_NAME) }).click();
    await pressPin(page, MANAGER_PIN);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible({
      timeout: READY_MS,
    });

    // Réglages > Données d'essai > greengrocer
    await page.goto('/?sim=1#/settings');
    const panel = page.getByTestId('trial-panel');
    await panel.getByRole('button', { name: 'Primeur' }).click();
    await panel.getByRole('button', { name: 'Charger un jeu d’essai' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Charger le jeu d’essai' }).click();
    await expect(page.getByText(/Jeu d’essai chargé/)).toBeVisible({ timeout: 400_000 });

    // The photos go out on their own, with progress, and the run ends with its confirmation.
    const photos = page.getByTestId('trial-photos');
    await expect(photos.getByText(/Photos envoyées : \d+ \/ \d+/)).toBeVisible({ timeout: 60_000 });
    await expect(photos.getByText('Les photos d’essai sont toutes envoyées.')).toBeVisible({
      timeout: 300_000,
    });

    const read = async () => {
      const res = await fetch(`${server.url}/v1/public/storefront`);
      return res.status === 200 ? ((await res.json()) as PublicStorefront) : null;
    };
    await expect
      .poll(async () => ((await read())?.products.filter((p) => p.imageId).length ?? 0) > 20, {
        timeout: 120_000,
        intervals: [2000],
      })
      .toBe(true);
    const withImage = (await read())!.products.find((p) => p.imageId)!;
    const img = await fetch(`${server.url}/v1/public/images/${withImage.imageId}`);
    expect(img.status).toBe(200);
    expect(img.headers.get('content-type')).toBe('image/webp');
    await context.close();
  });
});
