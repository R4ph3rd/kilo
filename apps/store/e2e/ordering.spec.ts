// K-PLT-133: click and collect on the store served by a real Kilo server (apps/server/dist), at
// /boutique/ on its own origin, so the session is the httpOnly cookie.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { buildServer, startServer, type RunningServer } from '../../desktop/e2e/server';

const SHOTS = 'test-results/k-plt-133';
const TOKEN = 'store-e2e-token';
const NAME = 'Invité Fictif';
const PHONE = '00 00 00 00 01';
const PASSWORD = 'motdepasse-test';

test.use({ reducedMotion: 'reduce', deviceScaleFactor: 1 });

async function seededServer(orders: boolean): Promise<RunningServer> {
  const server = await startServer({
    KILO_STORE_DIR: resolve(process.cwd(), 'dist'),
    KILO_DEVICE_TOKENS: JSON.stringify({ [TOKEN]: { storeId: 'S', deviceId: 'A' } }),
  });
  // Imported here: the workspace packages are built by `buildServer` first.
  const { seedStore } = await import('./seed');
  const { HttpTransport } = await import('../../../packages/db/src/sync/transport');
  await seedStore(new HttpTransport(server.url, TOKEN), { orders });
  return server;
}

let server: RunningServer;

test.beforeAll(async () => {
  test.setTimeout(120_000);
  mkdirSync(SHOTS, { recursive: true });
  buildServer();
  server = await seededServer(true);
});
test.afterAll(async () => {
  await server?.stop();
});

const at = (hash: string) => `${server.url}/boutique/${hash}`;

/** Polled: components that measure themselves settle just after a viewport change. */
async function noHorizontalOverflow(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    )
    .toBeLessThanOrEqual(0);
}

/** Screenshots at 390 and 1280, once per run (from the desktop project). */
async function shots(page: Page, name: string, project: string) {
  await noHorizontalOverflow(page);
  if (project !== 'desktop') return;
  const before = page.viewportSize()!;
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    await noHorizontalOverflow(page);
    // The sticky header belongs at the top of the full-page capture.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize(before);
}

async function fillCart(page: Page) {
  await page.goto(at('#/produit/miel'));
  await page.getByRole('button', { name: 'Ajouter au panier' }).click();
  await page.goto(at('#/produit/len'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lentilles vertes en vrac');
  await page.getByRole('button', { name: 'Ajouter au panier' }).click();
  await page.goto(at('#/panier'));
  await page.getByRole('button', { name: 'Commander' }).click();
  await expect(page).toHaveURL(/#\/commande$/);
}

async function pickSlot(page: Page) {
  const hours = page.getByRole('radiogroup', { name: 'Heure de retrait' });
  await hours.getByRole('radio').first().click();
}

async function orderNumber(page: Page): Promise<string> {
  const timeline = page.getByTestId('order-timeline');
  await expect(timeline).toBeVisible();
  return (await timeline.innerText()).match(/K-\d{4}/)![0];
}

test('guest order end to end, link kept, then cancelled', async ({ page }, testInfo) => {
  await page.goto(at(''));
  await expect(page.getByText('Nouveau : commandez en ligne')).toBeVisible();
  await fillCart(page);
  await expect(page.getByTestId('order-summary')).toContainText('Total estimé TTC');
  await pickSlot(page);
  await page.getByRole('button', { name: 'Commander sans compte' }).click();
  await expect(page.getByLabel(/E-mail/)).toHaveCount(0);
  await expect(page.getByText('conservées 24 mois')).toBeVisible();
  await page.getByLabel('Nom').fill(NAME);
  await page.getByLabel('Téléphone').fill(PHONE);
  await page.getByRole('checkbox').check();
  await shots(page, 'checkout', testInfo.project.name);
  await page.getByRole('button', { name: 'Commander', exact: true }).click();

  const number = await orderNumber(page);
  await expect(page.getByText('Commande envoyée')).toBeVisible();
  await expect(page.getByRole('main').getByText('Présentez votre numéro')).toBeVisible();
  const link = await page.getByLabel('Gardez ce lien pour suivre votre commande :').inputValue();
  expect(link).toContain(`#/commande/${number}?token=`);
  await shots(page, 'confirmation', testInfo.project.name);
  // The cart is empty and nothing personal is stored in the browser.
  await expect(page.getByRole('button', { name: 'Panier', exact: false }).first()).toHaveAttribute(
    'aria-label',
    'Panier, 0 article',
  );
  const storage = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
  expect(storage).not.toContain(NAME);
  expect(storage).not.toContain(PHONE);

  await page.goto(server.url + '/health');
  await page.goto(link);
  await expect(page.getByTestId('order-timeline')).toContainText(number);
  await page.getByRole('button', { name: 'Annuler la commande' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Annuler la commande' }).click();
  await expect(page.getByText('Vous avez annulé cette commande.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Annuler la commande' })).toHaveCount(0);

  // Placed and cancelled both carry their time.
  await expect(page.getByTestId('order-timeline').getByRole('listitem')).toHaveText([
    /Commande passée.*\d{2}:\d{2}/,
    /Annulée.*\d{2}:\d{2}/,
  ]);

  // The finished guest order: its contact can be erased.
  await page.getByRole('button', { name: 'Effacer mes coordonnées' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Effacer', exact: true }).click();
  await expect(page.getByText('Vos coordonnées ont été effacées.')).toBeVisible();
});

test('account sign-up, order, history, sign out, sign in, erasure', async ({ page }, testInfo) => {
  const email = `essai-${testInfo.project.name}@example.test`;
  await fillCart(page);
  await pickSlot(page);
  await page.getByRole('button', { name: 'Créer un compte' }).click();
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByLabel('Nom').fill(NAME);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByText(`Commande au nom de ${NAME}.`)).toBeVisible();
  // Same origin: an httpOnly cookie, no token in the page.
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === 'kilo_session')?.httpOnly).toBe(true);
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  await page.getByRole('button', { name: 'Commander', exact: true }).click();
  const number = await orderNumber(page);

  await page.goto(at('#/compte'));
  await page.reload();
  const list = page.getByTestId('account-orders');
  await expect(list).toContainText(number);
  await expect(page.getByText(`E-mail : ${email}`)).toBeVisible();
  await shots(page, 'account', testInfo.project.name);
  await list.getByRole('button').first().click();
  await expect(page.getByTestId('order-timeline')).toContainText(number);
  // An account order, once finished, offers no guest erasure.
  await page.getByRole('button', { name: 'Annuler la commande' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler la commande' }).click();
  await expect(page.getByText('Vous avez annulé cette commande.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Effacer mes coordonnées' })).toHaveCount(0);

  await page.goto(at('#/compte'));
  const form = page.getByTestId('password-form');
  await form.getByLabel('Mot de passe actuel').fill('mauvais-mot-de-passe');
  await form.getByLabel('Nouveau mot de passe').fill(`${PASSWORD}-2`);
  await form.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await expect(form.getByText('Mot de passe actuel incorrect.')).toBeVisible();
  await form.getByLabel('Mot de passe actuel').fill(PASSWORD);
  await form.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await expect(form.getByText('Mot de passe modifié')).toBeVisible();
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page.getByTestId('auth-card')).toBeVisible();
  await shots(page, 'sign-in', testInfo.project.name);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(`${PASSWORD}-2`);
  await page.getByRole('button', { name: 'Me connecter' }).click();
  await expect(list).toBeVisible();

  await page.getByRole('button', { name: 'Supprimer mes données' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('sans votre nom');
  await dialog.getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.getByText('Vos données ont été supprimées.')).toBeVisible();
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(`${PASSWORD}-2`);
  await page.getByRole('button', { name: 'Me connecter' }).click();
  await expect(page.getByText('E-mail ou mot de passe incorrect.')).toBeVisible();
});

test('privacy notice is a placeholder marked provisional', async ({ page }, testInfo) => {
  await page.goto(at('#/confidentialite'));
  await expect(page.getByText('Décision provisoire')).toBeVisible();
  await expect(page.getByText(/effacées 24 mois après/)).toBeVisible();
  await shots(page, 'privacy', testInfo.project.name);
});

test('online orders off: « Bientôt » and the M8 wording', async ({ page }) => {
  const closed = await seededServer(false);
  try {
    await page.goto(`${closed.url}/boutique/`);
    await expect(page.getByText('Nouveau : composez votre liste ici')).toBeVisible();
    await expect(page.getByText(/commandez en ligne/i)).toHaveCount(0);
    await page.goto(`${closed.url}/boutique/#/produit/miel`);
    await page.getByRole('button', { name: 'Ajouter au panier' }).click();
    await page.goto(`${closed.url}/boutique/#/panier`);
    await page.getByRole('button', { name: 'Commander' }).click();
    await expect(page.getByText(/Bientôt disponible : la commande en ligne/)).toBeVisible();
  } finally {
    await closed.stop();
  }
});
