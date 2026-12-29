import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openCatalogue, pressPin } from './helpers';
import {
  ADMIN_URL,
  adminDatabases,
  buildServer,
  startServer,
  storeLog,
  type RunningServer,
} from './server';

/**
 * K-PLT-168: the whole install journey on a real server in embedded mode. The wizard on the main
 * till loads the trial data, a second till joins with the code, sees a sale of the main till, sells
 * while the server is off (invariant 2), and its sale syncs when the server comes back.
 * `local_server()` is a mock reading the real secret files; syncing is left to the app's own timer.
 */
test.skip(!ADMIN_URL, 'KILO_TEST_ADMIN_DATABASE_URL is not set');

const dbs = adminDatabases();
let server: RunningServer;
let dataDir = '';
let serverEnv: Record<string, string> = {};

test.beforeAll(async () => {
  test.setTimeout(120_000);
  buildServer();
  const databaseUrl = dbs.create(`kilo_e2e_journey_${process.pid}_${Date.now()}`);
  dataDir = mkdtempSync(join(tmpdir(), 'kilo-journey-'));
  const config = join(dataDir, 'kilo-server.json');
  writeFileSync(config, JSON.stringify({ version: 1, databaseUrl }), { mode: 0o600 });
  serverEnv = {
    KILO_EMBEDDED_DB: '1',
    KILO_DATA_DIR: dataDir,
    KILO_CONFIG: config,
    KILO_EMBEDDED_SUPERUSER_URL: ADMIN_URL!,
    KILO_MDNS: '0',
  };
  server = await startServer(serverEnv);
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
/** A manager account of the trial dataset (analytics/fixtures/pilot_bulk.json). */
const TRIAL_MANAGER = { name: 'Alex Gérant', pin: '482913' };
const ADD_LINE_BUDGET_MS = 300;
const TICKET_BUDGET_MS = 3_000;
/** The sync interval is 15 s; after one failed cycle the retry is at most 30 s away. */
const SYNC_WAIT_MS = 90_000;
/** First pull of a new till: the whole trial history. */
const PULL_WAIT_MS = 240_000;

const next = (page: Page) => page.getByRole('button', { name: 'Continuer' }).click();
const nav = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

type Hook = import('../src/app/testHook').KiloTestHook;

/** Own events of this till not yet acknowledged by the server. */
const unpushed = (page: Page) =>
  page.evaluate(async () => {
    const { store } = (window as unknown as { __kiloTest: Hook }).__kiloTest;
    const pushed = Number((await store.getMeta('sync.pushedSeq')) ?? 0);
    return (await store.ownAfter(pushed)).length;
  });

/** The sales this till wrote itself. */
const ownSales = (page: Page) =>
  page.evaluate(async () => {
    const { store } = (window as unknown as { __kiloTest: Hook }).__kiloTest;
    return (await store.ownAfter(0))
      .filter((e) => e.type === 'sale.completed')
      .map((e) => ({ id: e.id, storeId: e.storeId }));
  });

/** An in-stock product sold by the piece, from the catalogue tab. */
async function pickProduct(page: Page) {
  await openCatalogue(page);
  const tile = page
    .getByTestId('catalogue-grid')
    .locator('[data-testid^="tile-"][data-stock="ok"]')
    .filter({ has: page.locator('small', { hasText: '/pièce' }) })
    .first();
  await expect(tile).toBeVisible();
  return {
    testId: (await tile.getAttribute('data-testid'))!,
    name: (await tile.locator('.kl-tile__name').textContent())!,
  };
}

/**
 * Sells one piece in cash. The add-line time is taken inside the page (no runner latency); the
 * ticket time runs from « Encaisser » to the confirmation and includes the runner's three clicks.
 */
async function sell(page: Page) {
  const product = await pickProduct(page);
  const addLineMs = await page.evaluate(
    ({ testId, name }) =>
      new Promise<number>((done) => {
        const tile = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;
        let started = 0;
        const observer = new MutationObserver(() => {
          const panel = document.querySelector('[data-testid="ticket-panel"]');
          if (!panel?.textContent?.includes(name)) return;
          observer.disconnect();
          done(performance.now() - started);
        });
        observer.observe(document.body, { subtree: true, childList: true, characterData: true });
        started = performance.now();
        tile.click();
      }),
    product,
  );

  const started = Date.now();
  await page.getByRole('button', { name: /^Encaisser/ }).click();
  await page.getByRole('button', { name: 'Compte juste' }).click();
  await page.getByRole('button', { name: 'Valider le ticket' }).click();
  const done = page.getByText(/Ticket n° \d+ validé/).first();
  await expect(done).toBeVisible();
  const ticketMs = Date.now() - started;
  const [, number, total] = /Ticket n° (\d+) validé : (.*€)/.exec((await done.textContent())!)!;
  return { number: number!, total: total!, addLineMs, ticketMs };
}

/** The row of a ticket in Retours, which lists the sales of the day from every till. */
async function expectTicket(page: Page, ticket: { number: string; total: string }) {
  await nav(page, 'Retours');
  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: ticket.number, exact: true }) })
    .filter({ hasText: ticket.total });
  await expect(row.first()).toBeVisible({ timeout: SYNC_WAIT_MS });
}

test('install, join a second till, sell with the main computer off, then sync', async ({
  browser,
}) => {
  test.setTimeout(600_000);

  // 1. The main till: wizard with the trial data.
  const main = await browser.newContext();
  await main.exposeFunction('__kiloLocalServer', () => ({
    url: server.url,
    setupSecret: secretFile('setup-secret'),
    localPairSecret: secretFile('local-pair-secret'),
  }));
  const till = await main.newPage();
  await till.goto('/?sim=1');
  await till.getByLabel('Nom du magasin').fill('Vrac des Halles');
  await till.getByLabel('Adresse du magasin').fill('2 place des Halles\n44000 Nantes');
  await next(till);
  await till.getByLabel('Nom du gérant').fill('Camille');
  await next(till);
  await pressPin(till, PIN);
  await next(till);
  await pressPin(till, PIN);
  await next(till);
  await till.getByRole('radio', { name: 'Jeu d’essai vrac' }).check({ force: true });
  await next(till);
  await till.getByRole('dialog').getByRole('button', { name: 'Charger le jeu d’essai' }).click();
  await expect(till.getByRole('heading', { name: 'Tout est prêt' })).toBeVisible({
    timeout: 200_000,
  });
  await till.getByRole('button', { name: 'Ouvrir la caisse' }).click();
  await expect(till.getByTestId('trial-badge')).toBeVisible();
  // The whole trial history reaches the server before anyone joins.
  await expect.poll(() => unpushed(till), { timeout: SYNC_WAIT_MS }).toBe(0);

  // 2. « Ajouter un appareil »: a code for a till.
  await nav(till, 'Réglages');
  const panel = till.getByTestId('add-device');
  await expect(panel.getByRole('radio', { name: 'Caisse' })).toBeChecked();
  await panel.getByRole('button', { name: 'Afficher le code' }).click();
  const code = (await panel.locator('.kl-code__digits').textContent())!;
  expect(code).toMatch(/^\d{6}$/);

  // 3. The second till joins with the typed address and the code, then signs in.
  const other = await browser.newContext();
  const second = await other.newPage();
  await second.goto('/?sim=1');
  await second.getByRole('button', { name: 'Rejoindre un magasin' }).click();
  await second.getByLabel('Adresse de la caisse principale').fill(`127.0.0.1:${server.port}`);
  await next(second);
  await second.getByLabel('Nom de l’appareil').fill('Caisse 2');
  await next(second);
  await pressPin(second, code);
  await second.getByRole('button', { name: 'Rejoindre' }).click();
  // The whole trial history comes down before the accounts show.
  const joined = Date.now();
  await expect(second.getByRole('heading', { name: 'Qui êtes-vous ?' })).toBeVisible({
    timeout: PULL_WAIT_MS,
  });
  const firstPullMs = Date.now() - joined;
  await second
    .getByTestId('user-list')
    .getByRole('button', { name: new RegExp(TRIAL_MANAGER.name) })
    .click();
  await pressPin(second, TRIAL_MANAGER.pin);
  await second.getByRole('button', { name: 'Se connecter' }).click();
  await expect(second.getByTestId('trial-badge')).toBeVisible({ timeout: SYNC_WAIT_MS });

  // 4. The main till sells; the second till sees the ticket after its own sync.
  await nav(till, 'Vente');
  const first = await sell(till);
  await expectTicket(second, first);

  // 5. The main computer goes off. The second till says so and still sells (invariant 2).
  const port = server.port;
  await server.stop();
  await expect(second.getByRole('status').filter({ hasText: 'Hors ligne' })).toBeVisible({
    timeout: SYNC_WAIT_MS,
  });
  await nav(second, 'Vente');
  const offline = await sell(second);
  console.log(
    `install journey: first pull ${firstPullMs} ms; offline sale n° ${offline.number}: ` +
      `add line ${offline.addLineMs.toFixed(0)} ms, ticket ${offline.ticketMs} ms`,
  );
  expect(offline.addLineMs).toBeLessThan(ADD_LINE_BUDGET_MS);
  expect(offline.ticketMs).toBeLessThan(TICKET_BUDGET_MS);
  // Ticket numbers run per till: this one differs, so the last check cannot match the first ticket.
  expect(offline.number).not.toBe(first.number);
  const sales = await ownSales(second);
  expect(sales).toHaveLength(1);
  expect(await unpushed(second)).toBeGreaterThan(0);

  // 6. The main computer is back on the same address: the sale syncs by itself.
  server = await startServer(serverEnv, { port });
  await expect.poll(() => unpushed(second), { timeout: SYNC_WAIT_MS }).toBe(0);
  const log = await storeLog(server, sales[0]!.storeId);
  expect(log.filter((e) => e.id === sales[0]!.id)).toHaveLength(1);
  await expectTicket(till, offline);

  await other.close();
  await main.close();
});
