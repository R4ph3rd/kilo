import { expect, test } from '@playwright/test';
import {
  confirmLine,
  createSupplier,
  mockSyncServer,
  openDelivery,
  packagedEan13,
  parcels,
  receive,
  scan,
  signInAsManager,
  SYNC_ORIGIN,
} from './helpers';

const nav = (page: import('@playwright/test').Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

test.beforeEach(async ({ page }) => {
  // Open Food Facts is unreachable on purpose: unknown codes fall through to manual creation.
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/#/reception');
  await signInAsManager(page);
  await createSupplier(page);
});

test('M1 (a, c, d): 20-line delivery by scanner, aliases on the second delivery, recall trace', async ({
  page,
}) => {
  const started = Date.now();
  await openDelivery(page, 'BL-M1-1');
  for (const p of parcels) await receive(page, p);
  await expect(page.locator('caption', { hasText: 'Lignes de la réception (20)' })).toBeVisible();
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText('20 lots créés, 20 étiquettes en file')).toBeVisible();
  const elapsedMs = Date.now() - started;
  console.log(`M1 acceptance (a): 20 lines entered and validated in ${elapsedMs} ms`);
  expect(elapsedMs).toBeLessThan(300_000);

  // (c) the second delivery recognises every code as an alias.
  await nav(page, 'Réception');
  await openDelivery(page, 'BL-M1-2');
  for (const p of parcels) {
    await scan(page, p.raw_code);
    const editor = page.getByTestId('line-editor');
    await expect(editor).toBeVisible();
    await expect(page.getByTestId('product-form')).toHaveCount(0);
    await expect(editor.getByText('Code connu')).toBeVisible();
    await confirmLine(page, p.kind === 'packaged');
  }
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText('20 lots créés, 20 étiquettes en file')).toBeVisible();

  // (d) recall: register, then the lot with its reception and remaining stock.
  await nav(page, 'Registre');
  await expect(page.locator('tbody tr')).toHaveCount(40);
  await page.locator('tbody tr').first().click();
  const trace = page.getByTestId('lot-trace');
  await expect(trace).toBeVisible();
  await expect(trace.getByText('Réception').first()).toBeVisible();
  await expect(trace.getByText('Reste en stock')).toBeVisible();
});

test('M1 (b): a packaged line without lot blocks validation until fixed', async ({ page }) => {
  await openDelivery(page, 'BL-M1-3');
  // EAN-13 carries no lot: the line is confirmed without one on purpose.
  await receive(page, packagedEan13, { skipLot: true });
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText('1 ligne(s) à corriger')).toBeVisible();
  await expect(
    page.getByText('Numéro de lot obligatoire pour un produit préemballé.'),
  ).toBeVisible();

  const editor = page.getByTestId('line-editor');
  await editor.getByLabel('N° de lot').fill('LOT-FIX-1');
  await editor.getByLabel('DLC / DDM').fill('31/12/2027');
  await editor.getByRole('button', { name: 'Enregistrer la ligne' }).click();
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText('1 lots créés, 1 étiquettes en file')).toBeVisible();
});

test('M1 (e): a paired device validates offline, then every event reaches the server once', async ({
  page,
  context,
}) => {
  // The code an admin issues for this device id: the mock answers /pair with its own identity.
  const server = await mockSyncServer(context, async () =>
    JSON.parse((await page.evaluate(() => localStorage.getItem('kilo.identity')))!),
  );
  await nav(page, 'Réglages');
  await page.getByLabel('Adresse du serveur').fill(SYNC_ORIGIN);
  await page.getByLabel('Code d’association').fill('ABCD-EFGH');
  await page.getByRole('button', { name: 'Associer cet appareil' }).click();
  await expect(page.getByText('Appareil associé au serveur.')).toBeVisible();
  const status = page.locator('header').getByRole('status');
  await expect(status).toContainText('Synchronisé');
  const alreadyOnServer = server.received.length;

  await nav(page, 'Réception');
  await openDelivery(page, 'BL-M1-4');
  await server.setReachable(false);
  for (const p of parcels.slice(0, 3)) await receive(page, p);
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText('3 lots créés, 3 étiquettes en file')).toBeVisible();
  // The next sync attempt (every 15 s) fails and the top bar shows what is waiting.
  await expect(status).toContainText(/Hors ligne · [1-9]\d* en attente/, { timeout: 25_000 });
  const duringOutage = server.received.length;
  expect(duringOutage).toBe(alreadyOnServer);

  await server.setReachable(true);
  await expect(status).toContainText('Synchronisé', { timeout: 30_000 });
  await expect(status).not.toContainText('en attente');
  expect(server.received.length).toBeGreaterThan(duringOutage);
  // Exactly once: no device and sequence number was pushed twice.
  const keys = server.received.map((e) => `${e.deviceId}#${e.seq}`);
  expect(new Set(keys).size).toBe(keys.length);
  const seqs = server.received.map((e) => e.seq).sort((a, b) => a - b);
  expect(seqs).toEqual(seqs.map((_, i) => i + 1));
});
