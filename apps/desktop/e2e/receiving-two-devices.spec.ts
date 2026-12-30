import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
  createSupplier,
  openDelivery,
  parcels,
  receive,
  signInAsManager,
  SYNC_ORIGIN,
  syncServerOf,
} from './helpers';

/**
 * K-RCV-022: a register and a phone validate the same delivery while both are offline. After the
 * sync both say so, the manager finds it in Gestion and closes it with a note.
 */
const STORE = 'store-e2e';
const QR = `kilo-setup:1?url=${encodeURIComponent(SYNC_ORIGIN)}&code=ABCD2345&store=${STORE}`;
const NUMBER = 'BL-DEUX';
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

interface Relayed {
  id: string;
  type: string;
}

/** One log shared by both contexts: what one device pushes, the other pulls. */
async function relay(context: BrowserContext, log: Relayed[]) {
  const state = { reachable: true };
  await context.route(`${SYNC_ORIGIN}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    if (!state.reachable) return route.abort('internetdisconnected');
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/pair')
      return json({
        storeId: STORE,
        token: 'e2e-token',
        ...(context === phoneContext
          ? { deviceId: 'mobile-e2e', role: 'mobile' }
          : { deviceId: 'register-e2e' }),
      });
    if (url.pathname.endsWith('/events') && req.method() === 'POST') {
      const { events } = req.postDataJSON() as { events: Relayed[] };
      const known = new Set(log.map((e) => e.id));
      log.push(...events.filter((e) => !known.has(e.id)));
      return json({ accepted: events.length, duplicates: 0, cursor: log.length });
    }
    if (url.pathname.endsWith('/events')) {
      const after = Number(url.searchParams.get('after') ?? 0);
      return json({ events: log.slice(after), cursor: log.length, more: false });
    }
    return route.fulfill({ status: 404, headers: cors });
  });
  return async (reachable: boolean) => {
    state.reachable = reachable;
    await context.setOffline(!reachable);
  };
}
let phoneContext: BrowserContext | null = null;

/** Elements past the right edge, outside the containers allowed to scroll (R-R2). */
async function expectNoOverflow(page: Page, step: string) {
  const wide = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const out: string[] = [];
    if (document.documentElement.scrollWidth > width) out.push('document');
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (el.closest('.kl-nav, .kl-table, .kl-tabs')) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 1 && r.height > 1 && (r.right > width + 0.5 || r.left < -0.5))
        out.push(`${el.tagName}.${String(el.getAttribute('class'))} ${Math.round(r.right)}`);
    }
    for (const box of document.querySelectorAll<HTMLElement>('.kl-dialog'))
      if (box.scrollWidth > box.clientWidth) out.push(`inner ${box.className}`);
    return out.slice(0, 8);
  });
  expect(wide, `overflow at step « ${step} »`).toEqual([]);
}

/** Checked at 360 and 390 px, photographed at 390 px. */
async function shot(page: Page, name: string) {
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 780 });
    await expectNoOverflow(page, `${name} ${width}`);
  }
  const dir = process.env['KILO_SHOTS'] ?? 'test-results/k-rcv-022';
  await page.screenshot({ path: `${dir}/${name}.png` });
}

test('two devices validate one delivery offline: warned after the sync, then settled', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const log: Relayed[] = [];
  const types = () => log.map((e) => e.type);

  // The register: the relay is laid over the mock server of the helpers.
  await syncServerOf(context);
  const tillOnline = await relay(context, log);
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/#/reception');
  await signInAsManager(page);
  await createSupplier(page);
  await openDelivery(page, NUMBER);
  await receive(page, parcels[0]!);
  await expect.poll(types, { timeout: 40_000 }).toContain('delivery.line_added');

  phoneContext = await browser.newContext({
    ...(baseURL ? { baseURL } : {}),
    viewport: { width: 390, height: 780 },
  });
  const phoneOnline = await relay(phoneContext, log);
  const phone = await phoneContext.newPage();
  await phone.addInitScript(() => {
    (window as unknown as Record<string, unknown>)['Capacitor'] = {};
  });
  await phone.goto('/#/reception');
  await phone.getByLabel('Texte de configuration').fill(QR);
  await phone.getByLabel('Texte de configuration').press('Enter');
  await phone.getByRole('button', { name: 'Reprendre' }).click({ timeout: 60_000 });
  await expect(phone.getByRole('button', { name: 'Valider la réception' })).toBeVisible();

  await tillOnline(false);
  await phoneOnline(false);
  for (const device of [page, phone]) {
    await device.getByRole('button', { name: 'Valider la réception' }).click();
    await expect(device.getByText(/1 lot créé/)).toBeVisible();
  }
  await tillOnline(true);
  await phoneOnline(true);
  await expect
    .poll(() => types().filter((x) => x === 'delivery.validated').length, { timeout: 60_000 })
    .toBe(2);

  // Both devices warn.
  for (const [device, name] of [
    [page, 'register'],
    [phone, 'phone'],
  ] as const) {
    await expect(device.getByText('À vérifier').filter({ visible: true })).toBeVisible({
      timeout: 60_000,
    });
    await device.setViewportSize({ width: 390, height: 780 });
    await shot(device, `01-${name}-list`);
    await device.getByRole('button', { name: 'Détail' }).filter({ visible: true }).click();
    await expect(device.getByRole('dialog').getByText('Réception validée deux fois')).toBeVisible();
    await shot(device, `02-${name}-detail`);
    await device.getByRole('button', { name: 'Fermer', exact: true }).click();
  }

  // The manager finds it in Gestion, follows the link and settles it with a note.
  await page.evaluate(() => {
    window.location.hash = '#/management';
  });
  const summary = page.getByTestId('issue-summary');
  await expect(summary).toBeVisible();
  await shot(page, '03-summary');
  await summary.getByRole('button', { name: `Voir la réception ${NUMBER}` }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'C’est réglé' }).click();
  await dialog.getByRole('textbox').fill('Compté, une perte enregistrée pour le surplus.');
  await shot(page, '04-settle');
  await dialog.getByRole('button', { name: 'C’est réglé' }).click();
  await expect(page.getByText('À vérifier')).toHaveCount(0);
  await expect.poll(types, { timeout: 60_000 }).toContain('issue.settled');
  await expect(phone.getByText('À vérifier')).toHaveCount(0, { timeout: 60_000 });
  await phoneContext.close();
});

test('the link of a warning opens an open delivery, and coming back opens nothing', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const log: Relayed[] = [];
  const types = () => log.map((e) => e.type);

  await syncServerOf(context);
  const tillOnline = await relay(context, log);
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/#/reception');
  await signInAsManager(page);
  await createSupplier(page);
  await openDelivery(page, NUMBER);
  await receive(page, parcels[0]!);
  await expect.poll(types, { timeout: 40_000 }).toContain('delivery.line_added');

  phoneContext = await browser.newContext({
    ...(baseURL ? { baseURL } : {}),
    viewport: { width: 390, height: 780 },
  });
  const phoneOnline = await relay(phoneContext, log);
  const phone = await phoneContext.newPage();
  await phone.addInitScript(() => {
    (window as unknown as Record<string, unknown>)['Capacitor'] = {};
  });
  await phone.goto('/#/reception');
  await phone.getByLabel('Texte de configuration').fill(QR);
  await phone.getByLabel('Texte de configuration').press('Enter');
  await phone.getByRole('button', { name: 'Reprendre' }).click({ timeout: 60_000 });
  await expect(phone.getByRole('button', { name: 'Valider la réception' })).toBeVisible();

  // Both change the lot of the same line, offline: both versions are kept after the sync.
  await tillOnline(false);
  await phoneOnline(false);
  for (const [device, lot] of [
    [page, 'LOT-CAISSE'],
    [phone, 'LOT-TELEPHONE'],
  ] as const) {
    await device
      .getByRole('button', { name: /^Modifier/ })
      .filter({ visible: true })
      .click();
    await device.getByTestId('line-editor').getByLabel('N° de lot').fill(lot);
    await device.getByRole('button', { name: 'Enregistrer la ligne' }).click();
    await expect(device.getByTestId('line-editor')).toBeHidden();
  }
  await tillOnline(true);
  await phoneOnline(true);
  await expect(page.getByText('Une ligne a été modifiée sur deux appareils')).toBeVisible({
    timeout: 60_000,
  });
  await phoneContext.close();

  await page.evaluate(() => {
    window.location.hash = '#/management';
  });
  await page
    .getByTestId('issue-summary')
    .getByRole('button', { name: `Voir la réception ${NUMBER}` })
    .click();
  await page.getByRole('button', { name: 'Retour aux réceptions' }).click();
  await expect(
    page.getByRole('button', { name: 'Reprendre' }).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'C’est réglé' })).toHaveCount(0);
});

/** Review round 3, R2: what was typed on the phone is named when the register validates first. */
test('a delivery validated on the register while the phone types: said, and nothing dropped', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const log: Relayed[] = [];
  const types = () => log.map((e) => e.type);

  await syncServerOf(context);
  await relay(context, log);
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/#/reception');
  await signInAsManager(page);
  await createSupplier(page);
  await openDelivery(page, NUMBER);
  await receive(page, parcels[0]!);
  await expect.poll(types, { timeout: 40_000 }).toContain('delivery.line_added');

  phoneContext = await browser.newContext({
    ...(baseURL ? { baseURL } : {}),
    viewport: { width: 390, height: 780 },
  });
  await relay(phoneContext, log);
  const phone = await phoneContext.newPage();
  await phone.addInitScript(() => {
    (window as unknown as Record<string, unknown>)['Capacitor'] = {};
  });
  await phone.goto('/#/reception');
  await phone.getByLabel('Texte de configuration').fill(QR);
  await phone.getByLabel('Texte de configuration').press('Enter');
  await phone.getByRole('button', { name: 'Reprendre' }).click({ timeout: 60_000 });
  await phone
    .getByRole('button', { name: /^Modifier/ })
    .filter({ visible: true })
    .click();
  await phone.getByTestId('line-editor').getByLabel('N° de lot').fill('LOT-SAISI');

  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText(/1 lot créé/)).toBeVisible();

  const title = phone.getByText(`Réception ${NUMBER} déjà validée`);
  await expect(title).toBeVisible({ timeout: 60_000 });
  await expect(phone.getByText(/modification non enregistrée \(lot LOT-SAISI\)/)).toBeVisible();
  // The line may already be in stock: its code is not offered again.
  await expect(phone.getByTestId('held-codes')).toHaveCount(0);
  await expect(title).toBeInViewport();
  await shot(phone, '05-phone-not-recorded');
  await phone.getByRole('button', { name: 'Compris' }).click();
  await expect(title).toHaveCount(0);
  await phoneContext.close();
});
