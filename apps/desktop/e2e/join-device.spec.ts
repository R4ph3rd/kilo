import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ADMIN_URL, adminDatabases, buildServer, startServer, type RunningServer } from './server';

/**
 * K-PLT-161: a manager creates a join code on the main till, a second browser context joins with
 * it and signs in to the same store. Real server in embedded mode, throwaway database; the Tauri
 * commands `local_server()` and `discover_servers()` are mocks. The server is reached over
 * loopback, which the LAN rule of `/join` accepts.
 */
test.skip(!ADMIN_URL, 'KILO_TEST_ADMIN_DATABASE_URL is not set');
test.describe.configure({ mode: 'serial' });

const dbs = adminDatabases();
let server: RunningServer;
let dataDir = '';

test.beforeAll(async () => {
  test.setTimeout(120_000);
  buildServer();
  const database = `kilo_e2e_join_${process.pid}_${Date.now()}`;
  const databaseUrl = dbs.create(database);
  dataDir = mkdtempSync(join(tmpdir(), 'kilo-join-'));
  const config = join(dataDir, 'kilo-server.json');
  writeFileSync(config, JSON.stringify({ version: 1, databaseUrl }), { mode: 0o600 });
  server = await startServer({
    KILO_EMBEDDED_DB: '1',
    KILO_DATA_DIR: dataDir,
    KILO_CONFIG: config,
    KILO_EMBEDDED_SUPERUSER_URL: ADMIN_URL,
    KILO_MDNS: '0',
  });
});
test.afterAll(async () => {
  await server?.stop();
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
  dbs.dropAll();
});

const secretFile = (name: string): string | null => {
  try {
    return readFileSync(join(dataDir, name), 'utf8').trim();
  } catch {
    return null;
  }
};

const PIN = '246813';
const digits = async (page: Page, value: string) => {
  for (const d of value) await page.getByRole('button', { name: d, exact: true }).click();
};
const next = (page: Page) => page.getByRole('button', { name: 'Continuer' }).click();
const discovered = () => [
  {
    instance: 'Kilo e2e',
    storeName: 'Vrac des Halles',
    version: 'e2e',
    port: server.port,
    addresses: ['127.0.0.1'],
  },
];

test('the main till shows a code, a second device joins with it', async ({ browser }) => {
  test.setTimeout(120_000);
  const main = await browser.newContext();
  await main.exposeFunction('__kiloLocalServer', () => ({
    url: server.url,
    setupSecret: secretFile('setup-secret'),
    localPairSecret: secretFile('local-pair-secret'),
  }));
  await main.exposeFunction('__kiloDiscoverServers', discovered);
  const till = await main.newPage();
  await till.goto('/?sim=1');
  await till.getByLabel('Nom du magasin').fill('Vrac des Halles');
  await till.getByLabel('Adresse du magasin').fill('2 place des Halles\n44000 Nantes');
  await next(till);
  await till.getByLabel('Nom du gérant').fill('Camille');
  await next(till);
  await digits(till, PIN);
  await next(till);
  await digits(till, PIN);
  await next(till);
  await till.getByRole('radio', { name: 'Magasin vide' }).check({ force: true });
  await next(till);
  await till.getByRole('button', { name: 'Ouvrir la caisse' }).click();
  await till.getByRole('button', { name: 'Réglages' }).click();

  const panel = till.getByTestId('add-device');
  await expect(panel.getByRole('radio', { name: 'Caisse' })).toBeChecked();
  await panel.getByRole('button', { name: 'Afficher le code' }).click();
  await expect(panel.getByText('même réseau')).toBeVisible();
  await expect(panel.getByText(/Valable encore (10:00|9:\d\d)/)).toBeVisible();
  const shown = await panel.locator('.kl-code__digits').textContent();
  expect(shown).toMatch(/^\d{6}$/);

  // The second device has no local server; it finds the store on the network.
  const other = await browser.newContext();
  await other.exposeFunction('__kiloDiscoverServers', discovered);
  const second = await other.newPage();
  await second.goto('/?sim=1');
  await second.getByRole('button', { name: 'Rejoindre un magasin' }).click();
  await expect(second.getByRole('radio', { name: 'Vrac des Halles' })).toBeChecked();
  await next(second);
  await second.getByLabel('Nom de l’appareil').fill('Caisse 2');
  await next(second);
  // A wrong code is refused with a way out, then the right one joins.
  await digits(second, shown === '000000' ? '111111' : '000000');
  await second.getByRole('button', { name: 'Rejoindre' }).click();
  await expect(second.getByText('Code refusé')).toBeVisible();
  await digits(second, shown!);
  await second.getByRole('button', { name: 'Rejoindre' }).click();

  // It sees the store: its accounts to sign in, then its name.
  await expect(second.getByRole('heading', { name: 'Qui êtes-vous ?' })).toBeVisible();
  await digits(second, PIN);
  await second.getByRole('button', { name: 'Se connecter' }).click();
  await expect(second.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
  await expect
    .poll(async () =>
      second.evaluate(async () => {
        const hook = (
          window as unknown as { __kiloTest?: import('../src/app/testHook').KiloTestHook }
        ).__kiloTest;
        return (await hook?.kilo?.queries.settings())?.['store.name'];
      }),
    )
    .toBe('Vrac des Halles');

  await other.close();
  await main.close();
});

test('a typed address joins too', async ({ browser }) => {
  test.setTimeout(60_000);
  const main = await browser.newContext();
  await main.exposeFunction('__kiloLocalServer', () => ({
    url: server.url,
    setupSecret: null,
    localPairSecret: secretFile('local-pair-secret'),
  }));
  const till = await main.newPage();
  await till.goto('/?sim=1');
  await digits(till, PIN);
  await till.getByRole('button', { name: 'Se connecter' }).click();
  await till.getByRole('button', { name: 'Réglages' }).click();
  const panel = till.getByTestId('add-device');
  await panel.getByRole('button', { name: 'Afficher le code' }).click();
  const shown = await panel.locator('.kl-code__digits').textContent();

  const other = await browser.newContext();
  const second = await other.newPage();
  await second.goto('/?sim=1');
  await second.getByRole('button', { name: 'Rejoindre un magasin' }).click();
  await second.getByLabel('Adresse de la caisse principale').fill(`127.0.0.1:${server.port}`);
  await next(second);
  await next(second);
  await digits(second, shown!);
  await second.getByRole('button', { name: 'Rejoindre' }).click();
  await expect(second.getByRole('heading', { name: 'Qui êtes-vous ?' })).toBeVisible();

  await other.close();
  await main.close();
});
