import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { setStoreName } from './helpers';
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
import { pairAndSignIn, seedProducts } from './storefront-setup';

// K-PLT-141: Réglages > Images IA and the image status of Gestion > Boutique en ligne, against a
// real Kilo server with the fake image provider (no network call, docs/plans/storefront-ai.md).

const STORE = 'store-ai';
const SHOTS = resolve(process.cwd(), 'test-results/k-plt-141');
const UNREACHABLE = 'Serveur injoignable : vérifiez le réseau et le serveur du magasin.';

test.describe('K-PLT-141: AI product images', () => {
  let server: RunningServer;
  let running = false;
  const dbs = ADMIN_URL ? adminDatabases() : undefined;

  test.beforeAll(async () => {
    buildServer();
    const database = dbs ? dbs.create(`kilo_e2e_ai_${Date.now().toString(36)}`) : TEST_URL;
    server = await startServer({
      ...(database ? { KILO_DATABASE_URL: database } : {}),
      KILO_AI_FAKE_PROVIDER: '1',
      KILO_SECRET_KEY: 'e2e-secret-key-0123456789',
    });
    running = true;
    mkdirSync(SHOTS, { recursive: true });
  });
  test.afterAll(async () => {
    if (running) await server.stop();
    dbs?.dropAll();
  });

  test('the manager configures the provider, generates one image and sees « Image IA »', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    await exposeServer(context, server.url);
    const page = await context.newPage();
    await page.route(/openfoodfacts\.org/, (route) => route.abort());
    await page.goto('/?sim=1#/sale');
    await pairAndSignIn(page, server.url, await issuePairingCode(server, STORE, 'register-ai'));
    await setStoreName(page);
    await seedProducts(page);

    const nav = (name: string) =>
      page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
    const openShop = async () => {
      await nav('Gestion');
      await page.getByRole('button', { name: 'Boutique en ligne', exact: true }).click();
      const shop = page.getByTestId('storefront-products');
      await expect(shop).toBeVisible();
      return shop;
    };

    // Published before AI is on, so nothing is generated on its own.
    let shop = await openShop();
    await shop.getByRole('switch', { name: 'Publier Pommes Gala' }).click();
    await expect
      .poll(
        async () => {
          const res = await fetch(`${server.url}/v1/public/storefront`);
          if (res.status !== 200) return 0;
          return ((await res.json()) as { products: unknown[] }).products.length;
        },
        { timeout: 90_000, intervals: [1000] },
      )
      .toBe(1);
    const row = () => shop.getByRole('row', { name: /Pommes Gala/ });
    await expect(row()).toContainText('Sans image');
    await expect(
      shop.getByRole('button', { name: 'Générer l’image de Pommes Gala' }),
    ).toBeDisabled();

    // Réglages > Images IA
    await nav('Réglages');
    const panel = page.getByTestId('ai-images');
    await expect(panel.getByLabel('Fournisseur', { exact: true })).toHaveValue('fake');
    await panel.getByLabel('Modèle').fill('fake-model');
    await panel.getByRole('switch', { name: 'Générer des images par IA' }).click();
    await expect(panel.getByText('Réglages enregistrés')).toBeVisible();
    await expect(panel.getByRole('switch', { name: 'Générer des images par IA' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    const key = panel.getByLabel('Clé API du fournisseur');
    await key.fill('e2e-fake-key-123');
    await key.press('Enter');
    await expect(panel.getByText('Clé enregistrée', { exact: true })).toBeVisible();
    await panel.getByRole('button', { name: 'Tester' }).click();
    await expect(panel.getByText('Clé valide')).toBeVisible();
    await panel.screenshot({ path: `${SHOTS}/reglages-images-ia.png` });

    // Generate one image.
    shop = await openShop();
    const generate = shop.getByRole('button', { name: 'Générer l’image de Pommes Gala' });
    await expect(generate).toBeEnabled({ timeout: 30_000 });
    await generate.click();
    await expect(row().getByText('Image IA', { exact: true })).toBeVisible({ timeout: 60_000 });
    await page.screenshot({ path: `${SHOTS}/boutique-produits.png` });
    await shop.getByRole('button', { name: 'Modifier Pommes Gala' }).click();
    const editor = page.getByTestId('product-editor');
    await expect(editor.getByText('Image générée par IA, non contractuelle')).toBeVisible();
    await editor.screenshot({ path: `${SHOTS}/boutique-apercu-ia.png` });
    await editor.getByRole('button', { name: 'Fermer' }).click();

    // Offline: the screens say so and nothing can be requested.
    await server.stop();
    running = false;
    await nav('Réglages');
    await expect(panel.getByText(UNREACHABLE)).toBeVisible({ timeout: 30_000 });
    await expect(
      panel.getByRole('button', { name: 'Générer les images manquantes' }),
    ).toBeDisabled();
    await panel.screenshot({ path: `${SHOTS}/reglages-hors-ligne.png` });
    shop = await openShop();
    await expect(shop.getByText(UNREACHABLE)).toBeVisible({ timeout: 30_000 });
    await expect(row().getByText('Image IA', { exact: true })).toBeVisible();
    await context.close();
  });
});
