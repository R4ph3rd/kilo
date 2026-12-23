import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { MANAGER_NAME, MANAGER_PIN, pressPin, setStoreName, openCatalogue } from './helpers';
import { nav, pay, scanLine, ticketLines } from './register';
import {
  ADMIN_URL,
  TEST_URL,
  adminDatabases,
  buildServer,
  exposeServer,
  issuePairingCode,
  startServer,
  storeLog,
  type RunningServer,
} from './server';

// M5 acceptance in the real app (docs/plans/m5-pilot.md, criteria 1 and 5, and the pilot flow):
// the web build talks to a real Kilo server (apps/server/dist/main.js) started on a free port.
//   A  no sale lost during a network cut (AC1)
//   B  a blank workstation restored from the server (AC5)
//   C  guided installer, trial dataset, one sale (pilot)
// Seeding goes through the app's own commands (page hook ?sim=1); sales go through the screens.

const READY_MS = 30_000;
const STORE = 'store-m5';
const TICKET_BUDGET_MS = 3_000;

interface HookKilo {
  createSupplier(i: { name: string }): Promise<{ id: string }>;
  createProduct(i: Record<string, unknown>): Promise<{ id: string }>;
  createSupplierProduct(i: Record<string, unknown>): Promise<{ id: string }>;
  openDelivery(i: Record<string, unknown>): Promise<{ id: string }>;
  addLine(id: string, line: Record<string, unknown>): Promise<unknown>;
  validateDelivery(id: string): Promise<{ ok: boolean }>;
  setManualPrice(productId: string, micros: number): Promise<unknown>;
  state(): Promise<{
    salesById: Map<string, unknown>;
    stockByProduct: Map<string, number>;
    products: Map<string, { name: string }>;
  }>;
}
type HookWindow = Window & { __kiloTest?: { kilo: HookKilo | null } };

/** An EAN-13 from its 12 first digits. */
function ean13(body: string): string {
  const sum = [...body].reduce((a, d, i) => a + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return `${body}${(10 - (sum % 10)) % 10}`;
}

const UNITS = [
  {
    key: 'lentilles',
    name: 'Lentilles vertes 500 g',
    code: ean13('376000000001'),
    price: 2_500_000,
  },
  { key: 'pates', name: 'Pâtes torsades 500 g', code: ean13('376000000002'), price: 1_800_000 },
  { key: 'the', name: 'Thé vert sencha', code: ean13('376000000003'), price: 6_000_000 },
] as const;
const WEIGHED = { key: 'pommes', name: 'Pommes Gala', price: 3_000_000 };

/** Catalogue, one delivery and prices, through the app's commands. Returns product ids by key. */
async function seedCatalogue(page: Page): Promise<Record<string, string>> {
  await page.waitForFunction(() => !!(window as HookWindow).__kiloTest?.kilo);
  return page.evaluate(
    async ({ units, weighed }) => {
      const k = (window as HookWindow).__kiloTest!.kilo!;
      const supplier = await k.createSupplier({ name: 'Fournisseur M5' });
      const delivery = await k.openDelivery({
        supplierId: supplier.id,
        number: 'BL-M5-1',
        date: new Date().toISOString().slice(0, 10),
      });
      const ids: Record<string, string> = {};
      const specs = [
        ...units.map((u) => ({ ...u, kg: false })),
        { key: weighed.key, name: weighed.name, price: weighed.price, kg: true, code: '' },
      ];
      for (const p of specs) {
        const product = await k.createProduct({
          name: p.name,
          category: p.kg ? 'Fruits' : 'Épicerie',
          kind: p.kg ? 'produce' : 'packaged',
          saleUnit: p.kg ? 'kg' : 'piece',
          vatBps: 550,
          allergens: [],
          defaultOrigin: 'France',
          dlcKind: p.kg ? 'none' : 'DDM',
        });
        ids[p.key] = product.id;
        const sp = await k.createSupplierProduct({
          supplierId: supplier.id,
          productId: product.id,
          ...(p.code ? { gtin: p.code } : {}),
          ...(p.kg ? { packSizeGrams: 10_000 } : { packSizeUnits: 12_000 }),
          purchasePriceHtMicros: 10_000_000,
        });
        await k.addLine(delivery.id, {
          supplierProductId: sp.id,
          packCount: 40,
          ...(p.kg ? { netWeightGrams: 400_000 } : {}),
          priceMicros: 10_000_000,
          lotNumber: `LOT-${p.key}`,
          expiry: '2027-08-18',
          expiryKind: p.kg ? 'DLC' : 'DDM',
          origin: 'FR',
        });
      }
      const res = await k.validateDelivery(delivery.id);
      if (!res.ok) throw new Error('seed delivery rejected');
      for (const p of specs) await k.setManualPrice(ids[p.key]!, p.price);
      return ids;
    },
    { units: [...UNITS], weighed: WEIGHED },
  );
}

/** First run on a real server: pair with the code, create the manager, sign in. */
async function pairAndSignIn(page: Page, serverUrl: string, code: string) {
  const info = test.info();
  if (info.timeout > 0 && info.timeout < 120_000) info.setTimeout(120_000);
  const pairingCode = page.getByLabel('Code d’association');
  await expect(pairingCode).toBeVisible({ timeout: READY_MS });
  await page.getByLabel('Adresse du serveur').fill(serverUrl);
  await pairingCode.fill(code);
  await page.getByRole('button', { name: 'Associer cet appareil' }).click();
  const bootstrap = page.getByLabel('Nom du gérant');
  await expect(bootstrap).toBeVisible({ timeout: READY_MS });
  await bootstrap.fill(MANAGER_NAME);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await pressPin(page, MANAGER_PIN);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await pressPin(page, MANAGER_PIN);
  await page.getByRole('button', { name: 'Créer le compte' }).click();
  await signIn(page);
}

async function signIn(page: Page) {
  const userList = page.getByTestId('user-list');
  await expect(userList).toBeVisible({ timeout: READY_MS });
  await userList.getByRole('button', { name: new RegExp(MANAGER_NAME) }).click();
  await pressPin(page, MANAGER_PIN);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible({
    timeout: READY_MS,
  });
}

/** Elapsed ms from `start` until « Ticket n° N validé » shows. */
async function validated(page: Page, n: number, start: number): Promise<number> {
  await expect(page.getByText(new RegExp(`Ticket n° ${n} validé`))).toBeVisible({
    timeout: 10_000,
  });
  return Date.now() - start;
}

/** One ticket of a unit product: scan its item code, pay by card. Returns the validation time. */
async function sellScanned(page: Page, code: string, n: number): Promise<number> {
  await scanLine(page, code, 1);
  const start = Date.now();
  await pay(page, { payments: [{ method: 'card', amountMicros: 0 }], totalMicros: 0 });
  return validated(page, n, start);
}

/** One ticket of a weighed product, read on the simulated scale (never rounded by the app). */
async function sellWeighed(page: Page, productId: string, grams: number, n: number) {
  await openCatalogue(page);
  await page.getByTestId(`tile-${productId}`).click();
  const weigh = page.getByTestId('weigh-panel');
  await expect(weigh).toBeVisible();
  const weight = page.getByLabel('Poids simulé (g)');
  await weight.fill('');
  await weight.fill(String(grams));
  await page.getByRole('switch', { name: 'Poids stable' }).check();
  await weigh.getByRole('button', { name: 'Ajouter au ticket' }).click();
  await expect(ticketLines(page)).toHaveCount(1);
  const start = Date.now();
  await pay(page, { payments: [{ method: 'card', amountMicros: 0 }], totalMicros: 0 });
  return validated(page, n, start);
}

const salesOf = <T extends { type: string }>(log: T[]) =>
  log.filter((e) => e.type === 'sale.completed');

async function stateSummary(page: Page) {
  return page.evaluate(async () => {
    const s = await (window as HookWindow).__kiloTest!.kilo!.state();
    const stock = [...s.stockByProduct.entries()]
      .map(([id, qty]) => [s.products.get(id)?.name ?? id, qty] as const)
      .sort((a, b) => (a[0] < b[0] ? -1 : 1));
    return { tickets: [...s.salesById.keys()].sort(), stock };
  });
}

test.describe.configure({ mode: 'serial' });

test.describe('M5 acceptance: network cut and restore', () => {
  let server: RunningServer;
  let restored: RunningServer | undefined;
  let backupDir = '';
  const dbs = ADMIN_URL ? adminDatabases() : undefined;
  const runId = Date.now().toString(36);
  let sourceSummary: Awaited<ReturnType<typeof stateSummary>>;
  let sourceSales: string[] = [];

  test.beforeAll(async () => {
    buildServer();
    const database = dbs ? dbs.create(`kilo_e2e_a_${runId}`) : TEST_URL; // PostgreSQL when available, else the in-memory server
    server = await startServer(database ? { KILO_DATABASE_URL: database } : {});
    backupDir = mkdtempSync(join(tmpdir(), 'kilo-e2e-backup-'));
  });
  test.afterAll(async () => {
    await server?.stop();
    await restored?.stop();
    dbs?.dropAll();
    if (backupDir) rmSync(backupDir, { recursive: true, force: true });
  });

  test('A: ten tickets sold with the network cut reach the server exactly once', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const context = await browser.newContext();
    const net = await exposeServer(context, server.url);
    const page = await context.newPage();
    await page.route(/openfoodfacts\.org/, (route) => route.abort());
    await page.goto('/?sim=1#/sale');
    await pairAndSignIn(page, server.url, await issuePairingCode(server, STORE, 'register-1'));
    await setStoreName(page);
    const ids = await seedCatalogue(page);
    await nav(page, 'Réglages');
    await nav(page, 'Vente');
    await openCatalogue(page);
    await expect(page.getByTestId(`tile-${ids['pommes']}`)).toBeVisible();

    // Online: one unit ticket, one weighed ticket.
    const durations: number[] = [];
    durations.push(await sellScanned(page, UNITS[0].code, 1));
    durations.push(await sellWeighed(page, ids['pommes']!, 740, 2));

    // Online sales reach the server on their own.
    await expect
      .poll(async () => salesOf(await storeLog(server, STORE)).length, { timeout: 60_000 })
      .toBe(2);

    // The network is cut: ten more tickets, units and weighed, each validated at once.
    await net.setReachable(false);
    for (let i = 0; i < 10; i++) {
      const n = 3 + i;
      durations.push(
        i % 3 === 2
          ? await sellWeighed(page, ids['pommes']!, 300 + i * 10, n)
          : await sellScanned(page, UNITS[i % 3 === 0 ? 1 : 2]!.code, n),
      );
    }
    for (const d of durations) expect(d).toBeLessThan(TICKET_BUDGET_MS);
    console.log(`ticket validation times (ms): ${durations.join(', ')}`);

    // Nothing reached the server during the cut.
    expect(salesOf(await storeLog(server, STORE))).toHaveLength(2);
    await net.setReachable(true);

    await expect
      .poll(async () => salesOf(await storeLog(server, STORE)).length, { timeout: 90_000 })
      .toBe(12);
    const sales = salesOf(await storeLog(server, STORE));
    sourceSales = sales.map((e) => e.id);
    expect(new Set(sourceSales).size).toBe(12);
    sourceSummary = await stateSummary(page);
    expect(sourceSummary.tickets).toHaveLength(12);
    await context.close();
  });

  test('B: a blank workstation is restored from the server with a clean audit', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    expect(sourceSales).toHaveLength(12);
    // PostgreSQL: backup, then restore into an empty database behind a second server (the first
    // one is gone). Otherwise the same in-memory server is the source.
    let target = server;
    if (dbs) {
      const file = join(backupDir, 'kilo-backup.json');
      const serverDir = resolve(process.cwd(), '../server');
      const sourceUrl = dbs.withDb(`kilo_e2e_a_${runId}`);
      const run = (script: string, args: string[], url: string) =>
        execFileSync(process.execPath, [script, ...args], {
          cwd: serverDir,
          env: {
            PATH: process.env['PATH'],
            KILO_CONFIG: join(backupDir, 'none.json'),
            KILO_DATABASE_URL: url,
          },
          encoding: 'utf8',
        });
      run('dist/backup.js', [file], sourceUrl);
      const targetUrl = dbs.create(`kilo_e2e_b_${runId}`);
      // The setup role is a superuser: no separate application role exists to grant.
      run('dist/restore.js', [file, '--without-app-role'], targetUrl);
      await server.stop();
      restored = await startServer({ KILO_DATABASE_URL: targetUrl });
      target = restored;
    }
    const audit = await fetch(`${target.url}/admin/stores/${STORE}/audit`, {
      headers: { authorization: `Bearer ${target.adminToken}` },
    });
    expect(((await audit.json()) as { ok: boolean }).ok).toBe(true);

    // A blank browser context: no storage, no identity, a new register of the same store.
    const context = await browser.newContext();
    await exposeServer(context, target.url);
    const page = await context.newPage();
    await page.route(/openfoodfacts\.org/, (route) => route.abort());
    await page.goto('/?sim=1#/sale');
    await page.getByRole('button', { name: 'Restaurer ce poste depuis la sauvegarde' }).click();
    await page.getByLabel('Adresse du serveur').fill(target.url);
    await page
      .getByLabel('Code d’association')
      .fill(await issuePairingCode(target, STORE, 'register-2'));
    await page.getByRole('button', { name: 'Associer cet appareil' }).click();

    const summary = page.getByTestId('restore-summary');
    await expect(summary).toBeVisible({ timeout: 60_000 });
    await expect(summary.getByText('Magasin restauré')).toBeVisible();
    await expect(summary.getByText(/Aucune anomalie bloquante/)).toBeVisible();
    await expect(page.getByTestId('restore-audit')).toBeVisible();
    await expect(page.getByTestId('restore-audit').getByText(/Échec|Erreur/)).toHaveCount(0);
    await expect(summary.getByText('Tickets', { exact: true }).locator('..')).toContainText('12');

    await page.getByRole('button', { name: 'Passer à la connexion' }).click();
    await signIn(page);

    // The same tickets and the same stock as the source register.
    await page.waitForFunction(() => !!(window as HookWindow).__kiloTest?.kilo);
    expect(await stateSummary(page)).toEqual(sourceSummary);
    await context.close();
  });
});

/**
 * Drops what the guided install created. Roles are cluster-wide: on a shared PostgreSQL, other
 * databases and schemas (server tests) may hold grants to `kilo_app`, which blocks `DROP ROLE`.
 * `DROP OWNED BY` in every database removes those grants first. Never throws: returns the problems.
 */
function dropInstallerObjects(dbs: ReturnType<typeof adminDatabases>): string[] {
  const problems: string[] = [];
  const run = (what: string, fn: () => unknown) => {
    try {
      fn();
    } catch (e) {
      problems.push(`${what}: ${(e as Error).message.split('\n')[0]}`);
    }
  };
  run('DROP DATABASE kilo', () => dbs.psql('DROP DATABASE IF EXISTS kilo WITH (FORCE)'));
  let names: string[] = [];
  run('list databases', () => {
    names = dbs
      .psql('SELECT datname FROM pg_database WHERE datallowconn')
      .split('\n')
      .map((n) => n.trim())
      .filter((n) => n !== '');
  });
  for (const name of names) {
    run(`DROP OWNED in ${name}`, () => {
      const url = dbs.withDb(name);
      for (const role of ['kilo_app', 'kilo_owner']) {
        const has = execFileSync(
          'psql',
          [
            url,
            '-v',
            'ON_ERROR_STOP=1',
            '-tA',
            '-c',
            `SELECT 1 FROM pg_roles WHERE rolname = '${role}'`,
          ],
          { encoding: 'utf8' },
        );
        if (has.trim() === '1')
          execFileSync('psql', [url, '-v', 'ON_ERROR_STOP=1', '-c', `DROP OWNED BY ${role}`], {
            encoding: 'utf8',
          });
      }
    });
  }
  run('DROP ROLE kilo_app', () => dbs.psql('DROP ROLE IF EXISTS kilo_app'));
  run('DROP ROLE kilo_owner', () => dbs.psql('DROP ROLE IF EXISTS kilo_owner'));
  return problems;
}

test.describe('M5 pilot flow', () => {
  // The recommended install creates the `kilo` database and the `kilo_owner` and `kilo_app` roles
  // (fixed names): the test only runs, and only cleans up, when none of them exist yet.
  const installerNames = () => {
    const dbs = adminDatabases();
    const exists = dbs.psql(
      `SELECT (SELECT count(*) FROM pg_database WHERE datname = 'kilo') + (SELECT count(*) FROM pg_roles WHERE rolname IN ('kilo_owner', 'kilo_app'))`,
    );
    return { dbs, free: exists.trim() === '0' };
  };

  test('C: guided install, trial dataset, one sale', async ({ browser }) => {
    test.skip(
      !ADMIN_URL,
      'KILO_TEST_ADMIN_DATABASE_URL is not set: no PostgreSQL administrator access',
    );
    test.setTimeout(420_000);
    const { dbs, free } = installerNames();
    test.skip(!free, 'a `kilo` database or a kilo_owner / kilo_app role already exists here');
    buildServer();
    // Setup mode: no database, no admin token; the one-time setup token is printed on the console.
    const fresh = await startServer({}, { adminToken: '' });
    let installed = false;
    let bodyFailed = false;
    let cleanupProblems: string[] = [];
    try {
      const token = /Setup token \(one time, keep it private\): (\S+)/.exec(fresh.output())?.[1];
      expect(token, 'the server prints its setup token').toBeTruthy();
      const admin = new URL(ADMIN_URL!);

      const context = await browser.newContext();
      await exposeServer(context, fresh.url);
      const page = await context.newPage();
      await page.route(/openfoodfacts\.org/, (route) => route.abort());
      await page.goto('/?sim=1#/sale');
      await page.getByRole('button', { name: 'Installer le serveur du magasin' }).click();
      await page.getByLabel('Adresse du serveur').fill(fresh.url);
      await page.getByLabel('Code d’installation').fill(token!);
      await page.getByRole('button', { name: 'Continuer' }).click();

      await page.getByLabel('Hôte').fill(admin.hostname);
      await page.getByLabel('Port', { exact: true }).fill(admin.port || '5432');
      await page.getByLabel('Compte administrateur').fill(decodeURIComponent(admin.username));
      await page.getByLabel('Mot de passe administrateur').fill(decodeURIComponent(admin.password));
      await page.getByRole('button', { name: 'Continuer' }).click();
      await expect(page.getByText(/Connexion à PostgreSQL réussie/)).toBeVisible({
        timeout: 30_000,
      });
      await page.getByRole('button', { name: 'Continuer' }).click();
      await expect(page.getByRole('textbox', { name: 'Mot de passe de kilo_owner' })).toBeVisible({
        timeout: 30_000,
      });
      await page.getByRole('button', { name: 'Continuer' }).click();
      installed = true; // from here the roles and the database may exist
      await page.getByRole('button', { name: 'Lancer l’installation' }).click();
      await page.getByRole('button', { name: 'Continuer' }).click({ timeout: 90_000 });
      await expect(page.getByText('Notez-les maintenant')).toBeVisible();
      const pairing = await page
        .getByRole('textbox', { name: 'Premier code d’association' })
        .inputValue();
      expect(pairing).not.toBe('');

      // Pairing with the code shown, then the manager account.
      await page.getByRole('button', { name: 'Associer cette caisse maintenant' }).click();
      const bootstrap = page.getByLabel('Nom du gérant');
      await expect(bootstrap).toBeVisible({ timeout: READY_MS });
      await bootstrap.fill(MANAGER_NAME);
      await page.getByRole('button', { name: 'Continuer' }).click();
      await pressPin(page, MANAGER_PIN);
      await page.getByRole('button', { name: 'Continuer' }).click();
      await pressPin(page, MANAGER_PIN);
      await page.getByRole('button', { name: 'Créer le compte' }).click();
      await signIn(page);
      await setStoreName(page);

      // The trial dataset, greengrocer.
      await nav(page, 'Réglages');
      const panel = page.getByTestId('trial-panel');
      await panel.getByRole('button', { name: 'Primeur', exact: true }).click();
      await panel.getByRole('button', { name: 'Charger un jeu d’essai' }).click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Charger le jeu d’essai', exact: true })
        .click();
      await expect(panel.getByText(/Jeu d’essai chargé/)).toBeVisible({ timeout: 300_000 });
      await expect(page.getByTestId('trial-badge')).toHaveText('Magasin d’essai');

      // One sale.
      await nav(page, 'Vente');
      await openCatalogue(page);
      const tile = page.locator('[data-testid^="tile-"]:not([data-stock="out"])').first();
      await expect(tile).toBeVisible();
      await tile.click();
      const weigh = page.getByTestId('weigh-panel');
      if (await weigh.isVisible()) {
        const weight = page.getByLabel('Poids simulé (g)');
        await weight.fill('');
        await weight.fill('500');
        await page.getByRole('switch', { name: 'Poids stable' }).check();
        await weigh.getByRole('button', { name: 'Ajouter au ticket' }).click();
      }
      await expect(ticketLines(page)).toHaveCount(1);
      await pay(page, { payments: [{ method: 'card', amountMicros: 0 }], totalMicros: 0 });
      await expect(page.getByText(/Ticket n° \d+ validé/)).toBeVisible({ timeout: 10_000 });
      await context.close();
    } catch (e) {
      bodyFailed = true;
      throw e;
    } finally {
      await fresh.stop();
      if (installed) {
        cleanupProblems = dropInstallerObjects(dbs);
        if (bodyFailed && cleanupProblems.length > 0)
          console.warn(`cleanup incomplete: ${cleanupProblems.join('; ')}`);
      }
    }
    // Reached only when the body passed: a cleanup problem never hides the body's result.
    if (cleanupProblems.length > 0)
      throw new Error(`cleanup incomplete: ${cleanupProblems.join('; ')}`);
  });
});
