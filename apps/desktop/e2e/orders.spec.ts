import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { MANAGER_NAME, MANAGER_PIN, pressPin, setStoreName, signInAsManager } from './helpers';
import { setLayout } from './register';
import { labelCode } from './sales-day';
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

// K-POS-039: an order placed through the real server's public API reaches the till's « Commandes »
// screen by sync, is accepted, a line is marked unavailable, it is marked ready, encaissé with a
// weighed line at the frozen (lower) price, and collected (docs/plans/m9-click-collect.md).

const READY_MS = 30_000;
const SYNC_MS = 90_000;
const STORE = 'store-m9';
const SHOTS = resolve(process.cwd(), 'test-results/k-pos-039');

interface HookKilo {
  createSupplier(i: { name: string }): Promise<{ id: string }>;
  createProduct(i: Record<string, unknown>): Promise<{ id: string }>;
  createSupplierProduct(i: Record<string, unknown>): Promise<{ id: string }>;
  openDelivery(i: Record<string, unknown>): Promise<{ id: string }>;
  addLine(id: string, line: Record<string, unknown>): Promise<unknown>;
  validateDelivery(id: string): Promise<{ ok: boolean }>;
  setManualPrice(productId: string, micros: number): Promise<unknown>;
  saveProductOnline(i: Record<string, unknown>): Promise<unknown>;
  assignItemCode(productId: string, itemCode: string): Promise<unknown>;
}
type HookWindow = Window & { __kiloTest?: { kilo: HookKilo | null } };

const PRODUCTS = [
  { key: 'pom', name: 'Pommes Gala', kg: true, price: 3_000_000 },
  { key: 'len', name: 'Lentilles vertes 500 g', kg: false, price: 2_500_000 },
  { key: 'mie', name: 'Miel de fleurs', kg: false, price: 8_000_000 },
];

async function seedProducts(page: Page): Promise<Record<string, string>> {
  await page.waitForFunction(() => !!(window as HookWindow).__kiloTest?.kilo);
  return page.evaluate(async (specs) => {
    const k = (window as HookWindow).__kiloTest!.kilo!;
    const supplier = await k.createSupplier({ name: 'Fournisseur M9' });
    const delivery = await k.openDelivery({
      supplierId: supplier.id,
      number: 'BL-M9',
      date: '2027-01-05',
    });
    const ids: Record<string, string> = {};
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
        ...(p.kg ? { packSizeGrams: 10_000 } : { packSizeUnits: 12_000 }),
        purchasePriceHtMicros: 10_000_000,
      });
      await k.addLine(delivery.id, {
        supplierProductId: sp.id,
        packCount: 40,
        ...(p.kg ? { netWeightGrams: 400_000 } : {}),
        priceMicros: 10_000_000,
        lotNumber: `LOT-${p.key}`,
        expiry: '2028-08-18',
        expiryKind: p.kg ? 'DLC' : 'DDM',
        origin: 'FR',
      });
    }
    const res = await k.validateDelivery(delivery.id);
    if (!res.ok) throw new Error('seed delivery rejected');
    for (const p of specs) {
      await k.setManualPrice(ids[p.key]!, p.price);
      await k.saveProductOnline({
        productId: ids[p.key]!,
        published: true,
        description: '',
        featured: false,
        sortRank: 0,
      });
    }
    return ids;
  }, PRODUCTS);
}

async function pairAndSignIn(page: Page, serverUrl: string, code: string) {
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
  const userList = page.getByTestId('user-list');
  await expect(userList).toBeVisible({ timeout: READY_MS });
  await userList.getByRole('button', { name: new RegExp(MANAGER_NAME) }).click();
  await pressPin(page, MANAGER_PIN);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible({
    timeout: READY_MS,
  });
}

const nav = (page: Page, name: string) =>
  page
    .getByRole('navigation')
    .getByRole('button', { name: new RegExp(name) })
    .click();

test.describe('K-POS-039: an online order from the server to the ticket', () => {
  let server: RunningServer;
  const dbs = ADMIN_URL ? adminDatabases() : undefined;

  test.beforeAll(async () => {
    buildServer();
    const database = dbs ? dbs.create(`kilo_e2e_m9_${Date.now().toString(36)}`) : TEST_URL;
    server = await startServer(database ? { KILO_DATABASE_URL: database } : {});
    mkdirSync(SHOTS, { recursive: true });
  });
  test.afterAll(async () => {
    await server?.stop();
    dbs?.dropAll();
  });

  test('accept, unavailable line, ready, encaisser with a weighing, collected', async ({
    browser,
  }) => {
    test.setTimeout(420_000);
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
    });
    await exposeServer(context, server.url);
    const page = await context.newPage();
    await page.route(/openfoodfacts\.org/, (route) => route.abort());
    await page.goto('/?sim=1#/sale');
    await pairAndSignIn(page, server.url, await issuePairingCode(server, STORE, 'register-m9'));
    await setStoreName(page);
    const ids = await seedProducts(page);

    // Gestion > Commandes en ligne: every day open, then switch on.
    await nav(page, 'Gestion');
    await page.getByRole('button', { name: 'Commandes en ligne', exact: true }).click();
    const settings = page.getByTestId('order-settings');
    for (const day of ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']) {
      await settings.getByRole('checkbox', { name: day, exact: true }).check();
      await settings.getByLabel(`Ouverture ${day}`).fill('00:00');
      await settings.getByLabel(`Fermeture ${day}`).fill('23:30');
    }
    await settings.getByRole('button', { name: 'Enregistrer les horaires' }).click();
    await expect(settings.getByText('Réglages des commandes enregistrés')).toBeVisible();
    await settings.getByRole('switch', { name: 'Prendre les commandes en ligne' }).click();
    await expect(settings.getByText('Commandes en ligne activées')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/reglages-1280.png`, fullPage: true });

    // Real public API: wait for the settings and catalogue to sync, then order.
    let slots: { start: string; end: string }[] = [];
    await expect
      .poll(
        async () => {
          const res = await fetch(`${server.url}/v1/public/ordering`);
          if (!res.ok) return 0;
          const body = (await res.json()) as { enabled: boolean; slots: typeof slots };
          slots = body.slots;
          const shop = await fetch(`${server.url}/v1/public/storefront`);
          const products = shop.ok
            ? ((await shop.json()) as { products: unknown[] }).products.length
            : 0;
          return body.enabled && products === 3 ? slots.length : 0;
        },
        { timeout: SYNC_MS, intervals: [1000] },
      )
      .toBeGreaterThan(5);

    const place = async (slot: number, name: string, lines: unknown[]) => {
      const res = await fetch(`${server.url}/v1/public/orders`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          lines,
          slot: slots[slot],
          name,
          phone: '00 00 00 00 01',
          consent: true,
        }),
      });
      expect(res.status, await res.clone().text()).toBe(201);
      return ((await res.json()) as { orderNumber: string }).orderNumber;
    };
    const full = [
      { productId: ids['pom'], kind: 'weight', quantity: 500 },
      { productId: ids['len'], kind: 'unit', quantity: 2000 },
      { productId: ids['mie'], kind: 'unit', quantity: 1000 },
    ];
    const main = await place(0, 'Client essai un', full);
    const second = await place(1, 'Client essai deux', [full[1]]);
    const third = await place(2, 'Client essai trois', [full[0], full[2]]);

    // The till raises the price afterwards: the customer keeps the lower frozen one.
    await page.evaluate(async (id) => {
      await (window as HookWindow).__kiloTest!.kilo!.setManualPrice(id, 4_000_000);
    }, ids['pom']!);

    // Orders arrive by sync: badge, notice on the till, cards with the name from the server.
    await nav(page, 'Vente');
    await expect(page.getByRole('button', { name: /Nouvelle commande/ })).toBeVisible({
      timeout: SYNC_MS,
    });
    await nav(page, 'Commandes');
    const queue = page.getByTestId('orders-screen');
    const card = (n: string) => queue.getByTestId(`order-${n}`);
    await expect(card(main)).toContainText('Client essai un', { timeout: READY_MS });
    await expect(card(third)).toBeVisible({ timeout: SYNC_MS });

    await card(second).getByRole('button', { name: 'Accepter' }).click();
    await card(third).getByRole('button', { name: 'Accepter' }).click();
    await card(third).getByRole('button', { name: 'Marquer prête' }).click();
    await card(main).getByRole('button', { name: 'Accepter' }).click();

    // Detail: contact with a call link, one line marked unavailable.
    await card(main).getByRole('button', { name: 'Détail' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('link', { name: 'Appeler' })).toHaveAttribute(
      'href',
      'tel:0000000001',
    );
    await dialog.getByRole('group', { name: 'Miel de fleurs' }).getByRole('switch').click();
    await expect(dialog.getByText('Non servi')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/detail-1280.png` });
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.screenshot({ path: `${SHOTS}/detail-1024.png` });
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).click();
    await page.screenshot({ path: `${SHOTS}/queue-1024.png` });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: `${SHOTS}/queue-1280.png` });

    await card(main).getByRole('button', { name: 'Marquer prête' }).click();
    await card(main).getByRole('button', { name: 'Encaisser' }).click();

    // The till: lentils prefilled, apples to weigh.
    const pickup = page.getByTestId('pickup-panel');
    await expect(pickup).toContainText('Pommes Gala : 500 g commandés');
    const ticket = page.getByTestId('ticket-panel');
    await expect(ticket).toContainText('Lentilles vertes 500 g');
    await expect(ticket).not.toContainText('Miel');
    await ticket.getByRole('button', { name: /Encaisser/ }).click();
    await expect(page.getByText(/Pesez les produits de la commande/)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/retrait-a-peser-1280.png` });
    await pickup.getByRole('button', { name: 'Peser Pommes Gala' }).click();
    const weigh = page.getByTestId('weigh-panel');
    await page.getByLabel('Poids simulé (g)').fill('512');
    await page.getByRole('switch', { name: 'Poids stable' }).check();
    await weigh.getByRole('button', { name: 'Ajouter au ticket' }).click();
    await expect(pickup).toContainText('Sur le ticket');
    // 512 g x 3,00 (frozen, below the 4,00 of the till) + 2 x 2,50 = 6,54.
    await expect(ticket.getByRole('button', { name: /Encaisser/ })).toContainText('6,54');
    await page.screenshot({ path: `${SHOTS}/retrait-1280.png` });

    // Interrupted (reload): the recovery names the order and brings the pickup panel back.
    await page.reload();
    const users = page.getByTestId('user-list');
    await expect(users).toBeVisible({ timeout: READY_MS });
    await users.getByRole('button', { name: new RegExp(MANAGER_NAME) }).click();
    await pressPin(page, MANAGER_PIN);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    const banner = page.getByTestId('recover-banner');
    await expect(banner).toContainText(`Commande ${main}.`, { timeout: READY_MS });
    await page.screenshot({ path: `${SHOTS}/reprise-1280.png` });
    await banner.getByRole('button', { name: 'Récupérer le ticket' }).click();
    await expect(pickup).toContainText('Sur le ticket');
    await expect(ticket.getByRole('button', { name: /Encaisser/ })).toContainText('6,54');
    await ticket.getByRole('button', { name: /Encaisser/ }).click();
    await page.getByRole('button', { name: 'Carte', exact: true }).click();
    await page.getByRole('button', { name: /Paiement accepté/ }).click();
    await expect(pickup).toBeHidden();

    // Collected, on the server too, linked to the ticket; no personal value in the log.
    await expect
      .poll(
        async () =>
          (await storeLog(server, STORE)).filter((e) => e.type === 'order.collected').length,
        { timeout: SYNC_MS, intervals: [2000] },
      )
      .toBe(1);
    const log = await storeLog(server, STORE);
    const sale = log.find((e) => e.type === 'sale.completed')!.payload['sale'] as {
      id: string;
      totalMicros: number;
    };
    expect(sale.totalMicros).toBe(6_540_000);
    expect(log.find((e) => e.type === 'order.collected')!.payload['ticketId']).toBe(sale.id);
    expect(JSON.stringify(log)).not.toContain('Client essai');
    await nav(page, 'Commandes');
    await expect(card(second)).toBeVisible();
    await expect(card(main)).toHaveCount(0);

    // A second pickup: the apples were weighed on the label scale; the label is the weighing and
    // keeps the frozen price (D12).
    await page.evaluate(async (id) => {
      await (window as HookWindow).__kiloTest!.kilo!.assignItemCode(id, '12345');
    }, ids['pom']!);
    await card(third).getByRole('button', { name: 'Encaisser' }).click();
    await expect(pickup).toContainText('Pommes Gala : 500 g commandés');
    await setLayout(page, 'weight');
    await page.keyboard.type(labelCode('12345', 512));
    await page.keyboard.press('Enter');
    await expect(pickup).toContainText('Sur le ticket');
    await expect(ticket).toContainText('Prix commande');
    // 512 g x 3,00 = 1,54 (not 2,05 at the current 4,00) + 8,00 of honey.
    await expect(ticket.getByRole('button', { name: /Encaisser/ })).toContainText('9,54');
    await page.screenshot({ path: `${SHOTS}/retrait-etiquette-1280.png` });
    await ticket.getByRole('button', { name: /Encaisser/ }).click();
    await page.getByRole('button', { name: 'Carte', exact: true }).click();
    await page.getByRole('button', { name: /Paiement accepté/ }).click();
    await expect(pickup).toBeHidden();
    await expect
      .poll(
        async () =>
          (await storeLog(server, STORE)).filter((e) => e.type === 'order.collected').length,
        { timeout: SYNC_MS, intervals: [2000] },
      )
      .toBe(2);
    await context.close();
  });

  test('a trial store shows its sample orders, without contact, through the same flow', async ({
    browser,
  }) => {
    test.setTimeout(600_000);
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.route(/openfoodfacts\.org/, (route) => route.abort());
    await page.goto('/?sim=1#/sale');
    await signInAsManager(page);
    await nav(page, 'Réglages');
    const panel = page.getByTestId('trial-panel');
    await panel.getByRole('button', { name: 'Primeur' }).click();
    await panel.getByRole('button', { name: 'Charger un jeu d’essai' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Charger le jeu d’essai' }).click();
    await expect(page.getByText(/Jeu d’essai chargé/)).toBeVisible({ timeout: 400_000 });

    await nav(page, 'Commandes');
    const queue = page.getByTestId('orders-screen');
    const column = (id: string) => queue.locator(`[data-column="${id}"] article`);
    await expect(column('incoming').first()).toBeVisible({ timeout: READY_MS });
    await expect(column('ready').first()).toBeVisible();
    await expect(queue.locator('.kl-ocard__customer')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/essai-queue-1280.png` });

    // One new order walks the whole flow.
    const number = (await column('incoming').first().getAttribute('aria-label'))!;
    const card = queue.getByTestId(`order-${number}`);
    await card.getByRole('button', { name: 'Accepter' }).click();
    await card.getByRole('button', { name: 'Détail' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Commande d’essai : aucune coordonnée.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).click();
    await card.getByRole('button', { name: 'Marquer prête' }).click();
    await card.getByRole('button', { name: 'Encaisser' }).click();
    const pickup = page.getByTestId('pickup-panel');
    await expect(pickup).toContainText(number);
    const weighButtons = pickup.getByRole('button', { name: /^Peser / });
    for (let i = 0; i < (await weighButtons.count()); i++) {
      await weighButtons.nth(i).click();
      // A product out of stock in the trial data asks for a confirmation.
      const oos = page.getByRole('dialog').getByRole('button', { name: 'Vendre' });
      const weigh = page.getByTestId('weigh-panel');
      await expect(oos.or(weigh)).toBeVisible();
      if (await oos.isVisible()) await oos.click();
      await page.getByLabel('Poids simulé (g)').fill('');
      await page.getByLabel('Poids simulé (g)').fill(String(500 + i));
      await page.getByRole('switch', { name: 'Poids stable' }).check();
      await weigh.getByRole('button', { name: 'Ajouter au ticket' }).click();
      await expect(weigh).toBeHidden();
    }
    const ticket = page.getByTestId('ticket-panel');
    await ticket.getByRole('button', { name: /Encaisser/ }).click();
    await page.getByRole('button', { name: 'Carte', exact: true }).click();
    await page.getByRole('button', { name: /Paiement accepté/ }).click();
    await expect(pickup).toBeHidden();
    await nav(page, 'Commandes');
    await expect(queue).toBeVisible();
    await expect(queue.getByTestId(`order-${number}`)).toHaveCount(0);
    await context.close();
  });
});
