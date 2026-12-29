import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ADMIN_URL, adminDatabases, buildServer, startServer, type RunningServer } from './server';

/**
 * K-PLT-159: first run against a real server in embedded mode (`--embedded-db`), in a throwaway
 * database. The config file is written first (the embedded plan creates a database named `kilo` and
 * fixed roles, which the shared test cluster must not get; the server's own tests cover that plan),
 * so the server only migrates it. The Tauri command `local_server()` is a mock that reads the real
 * secret files at each call.
 */
test.skip(!ADMIN_URL, 'KILO_TEST_ADMIN_DATABASE_URL is not set');
test.describe.configure({ mode: 'serial' });

const dbs = adminDatabases();
const running: { server: RunningServer; dataDir: string }[] = [];

test.beforeAll(() => {
  test.setTimeout(120_000);
  buildServer();
});
test.afterAll(async () => {
  for (const { server, dataDir } of running) {
    await server.stop();
    rmSync(dataDir, { recursive: true, force: true });
  }
  dbs.dropAll();
});

async function embeddedServer(name: string) {
  const database = `kilo_e2e_firstrun_${name}_${process.pid}_${Date.now()}`;
  const databaseUrl = dbs.create(database);
  const dataDir = mkdtempSync(join(tmpdir(), 'kilo-first-run-'));
  const config = join(dataDir, 'kilo-server.json');
  writeFileSync(config, JSON.stringify({ version: 1, databaseUrl }), { mode: 0o600 });
  const server = await startServer({
    KILO_EMBEDDED_DB: '1',
    KILO_DATA_DIR: dataDir,
    KILO_CONFIG: config,
    KILO_EMBEDDED_SUPERUSER_URL: ADMIN_URL,
  });
  running.push({ server, dataDir });
  return { server, dataDir };
}

const secretFile = (path: string): string | null => {
  try {
    return readFileSync(path, 'utf8').trim();
  } catch {
    return null;
  }
};

/** What K-PLT-170's `local_server()` answers, read from the server's data folder. */
async function fakeTauri(context: BrowserContext, server: RunningServer, dataDir: string) {
  await context.exposeFunction('__kiloLocalServer', () => ({
    url: server.url,
    setupSecret: secretFile(join(dataDir, 'setup-secret')),
    localPairSecret: secretFile(join(dataDir, 'local-pair-secret')),
  }));
}

const PIN = '246813';

async function digits(page: Page, pin: string) {
  for (const d of pin) await page.getByRole('button', { name: d, exact: true }).click();
}
const next = (page: Page) => page.getByRole('button', { name: 'Continuer' }).click();

async function answerWizard(page: Page, choice: string) {
  await expect(page.getByRole('heading', { name: 'Votre magasin' })).toBeVisible();
  await page.getByLabel('Nom du magasin').fill('Vrac des Halles');
  await page.getByLabel('Adresse du magasin').fill('2 place des Halles\n44000 Nantes');
  await next(page);
  await page.getByLabel('Nom du gérant').fill('Camille');
  await next(page);
  await digits(page, PIN);
  await next(page);
  await digits(page, PIN);
  await next(page);
  await page.getByRole('radio', { name: choice }).check({ force: true });
  await next(page);
  if (choice !== 'Magasin vide') {
    // A trial store cannot be emptied afterwards: it is confirmed first.
    await page.getByRole('dialog').getByRole('button', { name: 'Charger le jeu d’essai' }).click();
  }
}

/** Store settings as the till's own database has them (test hook, `?sim=1`). */
const tillSettings = (page: Page) =>
  page.evaluate(async () => {
    const hook = (window as unknown as { __kiloTest?: import('../src/app/testHook').KiloTestHook })
      .__kiloTest;
    return hook?.kilo?.queries.settings();
  });

test('empty store: three answers, the till opens, then another profile pairs silently', async ({
  browser,
}) => {
  const { server, dataDir } = await embeddedServer('empty');
  const context = await browser.newContext();
  await fakeTauri(context, server, dataDir);
  const page = await context.newPage();
  await page.goto('/?sim=1');
  await answerWizard(page, 'Magasin vide');
  await expect(page.getByRole('heading', { name: 'Tout est prêt' })).toBeVisible();
  await expect(page.getByTestId('setup-ready')).toContainText('sauvegarde automatique');
  // Nothing technical on screen.
  await expect(page.locator('body')).not.toContainText(/127\.0\.0\.1|setup-secret|246813/);
  await page.getByRole('button', { name: 'Ouvrir la caisse' }).click();
  await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
  await expect(page).toHaveURL(/#\/sale$/);
  await expect.poll(async () => (await tillSettings(page))?.['store.name']).toBe('Vrac des Halles');
  // The one-time secret is gone, the store is set up.
  expect(secretFile(join(dataDir, 'setup-secret'))).toBeNull();
  await context.close();

  // A new profile of the till (reinstall): paired silently, then the usual sign-in.
  const again = await browser.newContext();
  await fakeTauri(again, server, dataDir);
  const second = await again.newPage();
  await second.goto('/');
  await expect(second.getByRole('heading', { name: 'Qui êtes-vous ?' })).toBeVisible();
  await digits(second, PIN);
  await second.getByRole('button', { name: 'Se connecter' }).click();
  await expect(second.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
  await again.close();
});

test('trial store: the dataset loads and the store keeps the name typed in the wizard', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const { server, dataDir } = await embeddedServer('trial');
  const context = await browser.newContext();
  await fakeTauri(context, server, dataDir);
  const page = await context.newPage();
  await page.goto('/?sim=1');
  await answerWizard(page, 'Jeu d’essai vrac');
  await expect(page.getByRole('heading', { name: 'Tout est prêt' })).toBeVisible({
    timeout: 200_000,
  });
  await expect(page.getByText('n’a pas été chargé')).toHaveCount(0);
  const accounts = page.getByRole('table', { name: 'Comptes d’essai créés' });
  await expect(accounts.getByRole('row').filter({ hasText: 'Alex Gérant' })).toContainText(
    '482913',
  );
  await expect(page.getByTestId('setup-ready')).toContainText('Utilisez votre propre compte');
  await page.getByRole('button', { name: 'Ouvrir la caisse' }).click();
  await expect(page.getByTestId('trial-badge')).toBeVisible();
  await expect.poll(async () => (await tillSettings(page))?.['store.name']).toBe('Vrac des Halles');
  expect((await tillSettings(page))?.['store.address']).toBe('2 place des Halles\n44000 Nantes');
  await context.close();
});

test('a trial load cut short is finished at the next start', async ({ browser }) => {
  test.setTimeout(240_000);
  const { server, dataDir } = await embeddedServer('resume');
  const context = await browser.newContext();
  await fakeTauri(context, server, dataDir);
  const page = await context.newPage();
  // The dataset file never arrives, so the start is cut before anything of it is written.
  await page.route(/pilot_bulk/, () => {});
  await page.goto('/?sim=1');
  await answerWizard(page, 'Jeu d’essai vrac');
  await expect(page.getByTestId('trial-blocker')).toBeVisible({ timeout: 60_000 });
  await page.unroute(/pilot_bulk/);
  await page.reload();
  // The load ends with the same warning as the wizard's ready screen.
  const ready = page.getByTestId('trial-resume-ready');
  await expect(ready).toBeVisible({ timeout: 200_000 });
  await expect(ready).toContainText('Les codes PIN des comptes d’essai sont publics');
  await expect(ready).toContainText('Utilisez votre propre compte, « Camille »');
  await expect(
    ready
      .getByRole('table', { name: 'Comptes d’essai créés' })
      .getByRole('row')
      .filter({ hasText: 'Alex Gérant' }),
  ).toContainText('482913');
  await ready.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.getByRole('heading', { name: 'Qui êtes-vous ?' })).toBeVisible();
  // The wizard's account is listed first; the trial accounts come with the dataset.
  await page.getByText('Camille').first().click();
  await digits(page, PIN);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByTestId('trial-badge')).toBeVisible();
  await expect.poll(async () => (await tillSettings(page))?.['store.name']).toBe('Vrac des Halles');
  await context.close();
});
