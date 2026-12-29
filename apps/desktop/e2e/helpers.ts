import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

export interface Parcel {
  product: string;
  kind: 'packaged' | 'produce' | 'bulk';
  code_type: string;
  raw_code: string;
}

// Imported at test time from the shared analytics fixture (readable codes only).
const all: Parcel[] = (
  JSON.parse(
    readFileSync(resolve(process.cwd(), '../../analytics/fixtures/parcels_sample.json'), 'utf8'),
  ) as Parcel[]
).filter((p) => p.raw_code !== '');
export const parcels: Parcel[] = all.slice(0, 20);
export const packagedEan13: Parcel = all.find(
  (p) => p.kind === 'packaged' && p.code_type === 'ean13',
)!;

const KIND_LABEL = { packaged: 'Préemballé', produce: 'Fruits et légumes', bulk: 'Vrac' } as const;
const GS = '\x1d';

/** Types a code like a HID scanner: back-to-back keys, Ctrl+] for GS, then Enter. */
export async function scan(page: Page, code: string) {
  const parts = code.split(GS);
  for (const [i, part] of parts.entries()) {
    if (i > 0) await page.keyboard.press('Control+]');
    await page.keyboard.type(part);
  }
  await page.keyboard.press('Enter');
}

export async function openDelivery(page: Page, number: string) {
  await page.getByLabel('Fournisseur', { exact: true }).selectOption('Terres du Sud');
  await page.getByLabel('N° du bon de livraison').fill(number);
  await page.getByRole('button', { name: 'Ouvrir la réception' }).click();
  // Scans typed from here on must land in the field: wait for the focus, not just the field.
  await expect(page.getByLabel('Code scanné')).toBeFocused();
}

export async function confirmLine(page: Page, packaged: boolean, skipLot = false) {
  const editor = page.getByTestId('line-editor');
  const lot = editor.getByLabel('N° de lot');
  if (!skipLot && (await lot.inputValue()) === '') await lot.fill(`INT-${Date.now() % 100000}`);
  const dlc = editor.getByLabel('DLC / DDM');
  if (!skipLot && packaged && (await dlc.inputValue()) === '') await dlc.fill('31/12/2027');
  // An empty quantity blocks every line, a missing origin blocks fruit and vegetables.
  const quantity = editor.getByLabel(/Poids par colis|Pièces par colis/);
  if ((await quantity.inputValue()) === '') await quantity.fill('10');
  const origin = editor.getByLabel('Origine');
  if ((await origin.inputValue()) === '') await origin.fill('France');
  const before = await lineCount(page);
  await editor.getByRole('button', { name: 'Confirmer la ligne' }).click();
  await expect(editor).toBeHidden();
  // The list refreshes after the editor closes: the next scan must not count this line as its own.
  await expect.poll(() => lineCount(page)).toBeGreaterThan(before);
}

async function lineCount(page: Page): Promise<number> {
  const title = page.locator('b.heading', { hasText: /^Lignes de la réception/ });
  return Number(/\((\d+)\)/.exec(await title.innerText())?.[1]);
}

/**
 * Scans a parcel and waits for what it leads to: a creation form, a line to complete, or (D1, a
 * complete code) a line added at once.
 */
export async function scanParcel(page: Page, code: string): Promise<'form' | 'editor' | 'added'> {
  const before = await lineCount(page);
  await scan(page, code);
  let outcome: 'form' | 'editor' | 'added' | null = null;
  await expect
    .poll(async () => {
      if (await page.getByTestId('product-form').isVisible()) outcome = 'form';
      else if (await page.getByTestId('line-editor').isVisible()) outcome = 'editor';
      else if ((await lineCount(page)) > before) outcome = 'added';
      return outcome;
    })
    .not.toBeNull();
  return outcome!;
}

/** Scans one parcel; creates the product when the code is unknown. Returns true when created. */
export async function receive(
  page: Page,
  p: Parcel,
  opts: { skipLot?: boolean } = {},
): Promise<boolean> {
  const outcome = await scanParcel(page, p.raw_code);
  if (outcome === 'added') return false;
  const form = page.getByTestId('product-form');
  const editor = page.getByTestId('line-editor');
  let created = false;
  if (outcome === 'form') {
    created = true;
    await form.getByLabel('Nom du produit').fill(p.product);
    await form.getByRole('button', { name: KIND_LABEL[p.kind], exact: true }).click();
    const size = form.getByLabel(/Poids du colis|Pièces par colis/);
    if ((await size.inputValue()) === '') await size.fill('10');
    await form.getByLabel('Prix d’achat du colis HT').fill('10,00');
    await form.getByLabel('Aucun allergène').check();
    await form.getByRole('button', { name: 'Créer le produit' }).click();
    await expect(editor).toBeVisible();
  }
  await confirmLine(page, p.kind === 'packaged', opts.skipLot);
  return created;
}

/**
 * First paint of a cold app: the database opens and the identity is read before any of the screens
 * below shows. A loaded machine takes several seconds, so waits on a screen state get a bound
 * well above the 5 s default. They stay bounded: a real failure still fails, only later.
 */
const READY_MS = 30_000;
const SIGN_IN_TEST_MS = 90_000;

export const MANAGER_NAME = 'Gérante';
export const MANAGER_PIN = '246802';

export async function pressPin(page: Page, pin: string) {
  for (const d of pin) await page.getByRole('button', { name: d, exact: true }).click();
}

/** The route-mocked sync server of a browser context, installed on first use. */
const servers = new WeakMap<object, ReturnType<typeof mockSyncServer>>();
export function syncServerOf(context: BrowserContext) {
  let server = servers.get(context);
  if (!server) {
    // The code an admin issued for a new register: the mock answers /pair with this identity.
    server = mockSyncServer(context, async () => ({
      storeId: 'store-e2e',
      deviceId: 'register-e2e',
    }));
    servers.set(context, server);
  }
  return server;
}

/**
 * Opens the app signed in as the manager. First run: pairs through the route-mocked server (online,
 * once), creates the manager account, then signs in. Later runs only sign in.
 */
export async function signInAsManager(page: Page) {
  // Pairing, account creation and the PIN check come before the scenario proper: under load they
  // alone can use most of the default 30 s of a test, so the test gets room for them.
  const info = test.info();
  if (info.timeout > 0 && info.timeout < SIGN_IN_TEST_MS) info.setTimeout(SIGN_IN_TEST_MS);
  const server = await syncServerOf(page.context());
  const bootstrap = page.getByLabel('Nom du gérant');
  const signOut = page.getByRole('button', { name: 'Se déconnecter' });
  const userList = page.getByTestId('user-list');
  const pairingCode = page.getByLabel('Code d’association');
  // The ready state is one of the four screens, never the blank page while the database opens.
  await expect(pairingCode.or(bootstrap).or(userList).or(signOut)).toBeVisible({
    timeout: READY_MS,
  });
  if (await signOut.isVisible()) return server;
  if (await pairingCode.isVisible()) {
    await page.getByLabel('Adresse du serveur').fill(SYNC_ORIGIN);
    await pairingCode.fill('ABCD-EFGH');
    await page.getByRole('button', { name: 'Associer cet appareil' }).click();
    await expect(bootstrap).toBeVisible({ timeout: READY_MS });
  }
  if (await bootstrap.isVisible()) {
    await bootstrap.fill(MANAGER_NAME);
    await page.getByRole('button', { name: 'Continuer' }).click();
    await pressPin(page, MANAGER_PIN);
    await page.getByRole('button', { name: 'Continuer' }).click();
    await pressPin(page, MANAGER_PIN);
    await page.getByRole('button', { name: 'Créer le compte' }).click();
    await expect(userList).toBeVisible({ timeout: READY_MS });
  }
  await userList.getByRole('button', { name: new RegExp(MANAGER_NAME) }).click();
  await pressPin(page, MANAGER_PIN);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(signOut).toBeVisible({ timeout: READY_MS });
  return server;
}

/** Creates the supplier used by the receiving scenarios (the app starts empty). */
export async function createSupplier(page: Page, name = 'Terres du Sud') {
  await page.getByRole('button', { name: 'Nouveau fournisseur' }).click();
  await page.getByLabel('Nom du fournisseur').fill(name);
  await page.getByRole('button', { name: 'Créer le fournisseur' }).click();
}

export const SYNC_ORIGIN = 'https://sync.e2e.test';

interface RecordedEvent {
  deviceId: string;
  seq: number;
}

/**
 * In-memory stand-in for the sync server: /pair hands back the identity of this device (as an
 * admin-issued code for its own device id would), /push records every event it receives and
 * /pull returns them. Every push attempt is kept so a test can prove each event arrived once.
 */
async function mockSyncServer(
  context: import('@playwright/test').BrowserContext,
  identity: () => Promise<{ storeId: string; deviceId: string }>,
) {
  const received: RecordedEvent[] = [];
  const state = { reachable: true };
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  };
  await context.route(`${SYNC_ORIGIN}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    // Playwright answers routed requests before the offline emulation applies: cut them here.
    if (!state.reachable) return route.abort('internetdisconnected');
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/pair') {
      return json({ ...(await identity()), token: 'e2e-device-token' });
    }
    if (url.pathname.endsWith('/events') && req.method() === 'POST') {
      const body = req.postDataJSON() as { events: RecordedEvent[] };
      received.push(...body.events);
      return json({ accepted: body.events.length, duplicates: 0, cursor: received.length });
    }
    if (url.pathname.endsWith('/events') && req.method() === 'GET') {
      return json({ events: [], cursor: received.length, more: false });
    }
    return json({ error: 'not_found' }, 404);
  });
  return {
    received,
    /** Makes the mock server reachable or not, together with the browser's offline mode. */
    setReachable: async (reachable: boolean) => {
      state.reachable = reachable;
      await context.setOffline(!reachable);
    },
  };
}

/** The manager sets the store name in the guided setup of Réglages: the till stays closed without it. */
export async function setStoreName(page: Page, name = 'Épicerie du Marché') {
  await page.getByRole('navigation').getByRole('button', { name: 'Réglages' }).click();
  const guide = page.getByTestId('store-setup');
  await guide.getByLabel(/Nom du magasin/).fill(name);
  await guide.getByRole('button', { name: 'Enregistrer le magasin' }).click();
  await expect(guide.getByText('Magasin enregistré.')).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Vente' }).click();
}
