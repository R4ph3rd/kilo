import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
// Relative: the pure money formatter only, the package index pulls React and CSS.
import { eur } from '../../../packages/design-system/src/components/eur/eur';
import { launchWithCamera } from './camera';
import { setStoreName, signInAsManager } from './helpers';
import { events, scanLine, ticketLines, typeKeys, type StoredEvent } from './register';

/**
 * K-PLT-155: the former till's files (K-ANA-015) imported through the wizard, checked against
 * `expected.json`, then an imported product scanned at the counter and at receiving, and the Z of
 * the day left as it was by the sales history. Never edit the expected file to make this pass.
 */
const ROOT = resolve(process.cwd(), '../../analytics/fixtures/import');
const expected = JSON.parse(readFileSync(resolve(ROOT, 'expected.json'), 'utf8'));
const sets = expected.sets;

const FILES = {
  suppliers: 'fournisseurs.csv',
  products: 'produits.csv',
  references: 'references.csv',
  stock: 'stock.csv',
} as const;
const ENTITIES = ['supplier', 'product', 'reference', 'stock'] as const;
const ACTIONS = ['conflict', 'rejected', 'create', 'update', 'unchanged'] as const;
/** « Huile d'olive 50 cl »: a packaged product of the clean files, sold by piece. */
const OIL = { id: '000131', name: "Huile d'olive", gtin: '0952000000019' };

const goTo = (page: Page, hash: string) =>
  page.evaluate((h) => {
    window.location.hash = h;
  }, hash);
const nav = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

/** Files, columns, preview, dry run: the suggested columns are enough for the fixtures. */
async function simulate(page: Page, set: string, step: (name: string) => Promise<void>) {
  await page.getByRole('button', { name: 'Importer le catalogue et le stock' }).click();
  await step('files');
  for (const [slot, name] of Object.entries(FILES)) {
    const box = page.getByTestId(`file-${slot}`);
    await box.locator('input[type=file]').setInputFiles(resolve(ROOT, set, name));
    await expect(box.getByRole('button', { name: `Retirer ${name}` })).toBeVisible();
  }
  await step('files-chosen');
  const next = page.getByRole('button', { name: 'Continuer', exact: true });
  await next.click();
  await expect(page.getByTestId('mapping-stock')).toBeVisible();
  await step('mapping');
  await next.click();
  const run = page.getByRole('button', { name: 'Simuler l’import' });
  await expect(run).toBeVisible();
  await step('preview');
  await run.click();
  await expect(page.getByTestId('import-defaults')).toBeVisible();
  await step('report');
}

/** The counts table of the dry run, as the person reads it. */
async function shownCounts(page: Page) {
  const rows = page.getByRole('table').first().getByRole('row');
  const out: Record<string, Record<string, number>> = {};
  for (const [i, entity] of ENTITIES.entries()) {
    const cells = await rows
      .nth(i + 1)
      .getByRole('cell')
      .allInnerTexts();
    out[entity] = Object.fromEntries(ACTIONS.map((a, n) => [a, Number(cells[n + 1])]));
  }
  return out;
}

async function apply(page: Page, conflicts: number) {
  await page.getByLabel(/^Je confirme ces valeurs/).check();
  if (conflicts > 0)
    await page.getByLabel(`J’ai vu que les lignes en conflit (${conflicts}) ne seront`).check();
  await page.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(page.getByText('Import terminé')).toBeVisible({ timeout: 60_000 });
}

/** Former article codes by product id. */
function articles(log: StoredEvent[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of log) {
    if (e.type !== 'product.created') continue;
    const p = e.payload['product'] as { id: string; externalRef?: { id: string } };
    if (p.externalRef) out.set(p.id, p.externalRef.id);
  }
  return out;
}

/** Opening quantities written to the log, per article of the former till. */
function openingQuantities(log: StoredEvent[]) {
  const ids = articles(log);
  const out: Record<string, number[]> = {};
  for (const e of log) {
    const opening =
      (e.type === 'stock.moved' && e.payload['reason'] === 'opening') ||
      e.type === 'stock.opening_pending';
    if (!opening) continue;
    (out[ids.get(e.payload['productId'] as string)!] ??= []).push(e.payload['quantity'] as number);
  }
  for (const list of Object.values(out)) list.sort((a, b) => a - b);
  return out;
}

const count = (log: StoredEvent[], type: string) => log.filter((e) => e.type === type).length;

/** Stock of the clean file, in grams or milli-units. */
function cleanStock(): Record<string, number[]> {
  const [, ...rows] = readFileSync(resolve(ROOT, 'clean', 'stock.csv'), 'utf8')
    .trim()
    .split('\n');
  return Object.fromEntries(
    rows.map((row) => {
      const cells = row.split(';');
      return [cells[0]!, [Math.round(Number(cells[4]!.replace(',', '.')) * 1000)]];
    }),
  );
}

async function zScreen(page: Page): Promise<string> {
  await nav(page, 'Clôture Z');
  const main = page.getByRole('main');
  await expect(main.getByRole('button', { name: /Clôturer/ })).toBeVisible();
  await expect(main).toContainText(eur(10_750_000));
  return main.innerText();
}

test('import of the former till, sale and receipt of an imported product, Z unchanged', async () => {
  test.setTimeout(240_000);
  const cam = await launchWithCamera({ width: 1280, height: 800 });
  const { page } = cam;
  try {
    await page.route(/openfoodfacts\.org/, (route) => route.abort());
    await page.goto('/?sim=1#/reception');
    const server = await signInAsManager(page);
    await setStoreName(page);
    await goTo(page, '#/management/import');
    await simulate(page, 'clean', async (name) => {
      // Offline from here: the parser is loaded, as in an installed app, and reads on the device.
      if (name === 'files-chosen') await server.setReachable(false);
    });
    expect(await shownCounts(page)).toEqual(sets.clean.plan);
    expect(count(await events(page), 'product.created')).toBe(0);
    await apply(page, 0);
    let log = await events(page);
    expect(count(log, 'product.created')).toBe(sets.clean.plan.product.create);
    // Kilo adds one placeholder supplier of its own for the lots the files give no supplier.
    const suppliers = log.filter((e) => e.type === 'supplier.created');
    expect(
      suppliers.filter(
        (e) =>
          (e.payload['supplier'] as { externalRef?: { source: string } }).externalRef?.source ===
          'geskopro',
      ),
    ).toHaveLength(sets.clean.plan.supplier.create);
    expect(openingQuantities(log)).toEqual(cleanStock());
    expect(count(log, 'stock.opening_pending')).toBe(sets.clean.stockReasons.to_complete);

    // An imported product sold at the counter with the price of the former till.
    await nav(page, 'Vente');
    await scanLine(page, OIL.gtin, 1);
    await expect(ticketLines(page)).toContainText(OIL.name);
    await page.getByRole('button', { name: /^Encaisser/ }).click();
    await page.getByRole('button', { name: 'Compte juste' }).click();
    await page.getByRole('button', { name: 'Valider le ticket' }).click();
    await expect(page.getByText(/Ticket n° 1 validé/)).toBeVisible();
    const zBefore = await zScreen(page);

    // Sales history of the former till.
    await goTo(page, '#/management/import');
    await page.getByRole('button', { name: 'Importer l’historique des ventes' }).click();
    const wizard = page.getByTestId('sales-wizard');
    // Back online only for the browser to load the parser again: this web build has no local copy.
    await server.setReachable(true);
    await wizard.locator('input[type=file]').setInputFiles(resolve(ROOT, 'clean', 'ventes.csv'));
    await expect(wizard.getByRole('button', { name: 'Retirer ventes.csv' })).toBeVisible();
    await server.setReachable(false);
    await wizard.getByRole('button', { name: 'Continuer', exact: true }).click();
    await wizard.getByRole('button', { name: 'Simuler l’import' }).click();
    await expect(wizard.getByText('Simulation : rien n’est encore écrit.')).toBeVisible();
    expect(count(await events(page), 'sales_history.imported')).toBe(0);
    await wizard.getByRole('button', { name: 'Importer', exact: true }).click();
    await expect(wizard.getByText('Import terminé')).toBeVisible({ timeout: 60_000 });
    await wizard.getByRole('button', { name: 'Historique importé' }).click();
    const history = page.getByTestId('sales-history');
    const months = Object.entries(sets.clean.sales.months as Record<string, number>);
    for (const [month, total] of months) {
      const label = `${month.slice(5)}/${month.slice(0, 4)}`;
      await expect(history.getByRole('row').filter({ hasText: label })).toContainText(eur(total));
    }

    // Statistics only: no ticket, and the Z of the day reads as before.
    log = await events(page);
    expect(count(log, 'sales_history.imported')).toBe(Object.keys(sets.clean.sales.days).length);
    expect(count(log, 'sale.completed')).toBe(1);
    expect(await zScreen(page)).toBe(zBefore);
    await typeKeys(page.getByRole('main'), '10,75');
    await expect(page.getByText('Aucun écart de caisse')).toBeVisible();
    await page.getByRole('button', { name: /Clôturer/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Clôturer' }).click();
    await expect(page.getByText(/Journée du .* clôturée/)).toBeVisible();

    // The camera recognises the imported product at its supplier's next delivery. The decoder is
    // loaded on first use, so the browser is online again (the phone scenario runs offline).
    await server.setReachable(true);
    await nav(page, 'Réception');
    await page.getByLabel('Fournisseur', { exact: true }).selectOption('Coopérative Essai Bêta');
    await page.getByLabel('N° du bon de livraison').fill('BL-IMPORT-1');
    await page.getByRole('button', { name: 'Ouvrir la réception' }).click();
    await cam.show({ format: 'EAN13', text: OIL.gtin });
    await page.getByRole('button', { name: 'Scanner avec la caméra' }).click();
    const overlay = page.getByTestId('receiving-camera');
    await expect(overlay.getByText('Code reconnu').first()).toBeVisible({ timeout: 20_000 });
    await overlay.getByRole('button', { name: 'Compléter la ligne' }).click();
    await expect(page.getByTestId('line-editor')).toContainText(OIL.name);
    await expect(page.getByTestId('product-form')).toHaveCount(0);
    expect(count(await events(page), 'product.created')).toBe(sets.clean.plan.product.create);
  } finally {
    await cam.browser.close();
  }
});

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

/** Opens the conflict of one line of the stock file and picks a choice. */
async function resolveStockLine(page: Page, line: number, choice: string) {
  const rows: Locator = page.getByTestId('import-lines').getByRole('row');
  const row = rows.filter({
    has: page.getByRole('cell', { name: 'stock.csv', exact: true }),
    hasText: new RegExp(`^\\s*${line}\\s*stock\\.csv`),
  });
  await row.getByRole('button', { name: 'Résoudre' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Que faire ?').selectOption({ label: choice });
  await expectNoOverflow(page, 'conflict');
  await dialog.getByRole('button', { name: 'Appliquer ce choix' }).click();
  await expect(page.getByText('Choix faits : 1')).toBeVisible();
}

test('import wizard at 390 px: repeated stock row, ambiguous date, no overflow', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.goto('/?sim=1#/reception');
  await signInAsManager(page);
  await page.setViewportSize({ width: 390, height: 780 });
  await goTo(page, '#/management/import');
  const step = (name: string) => expectNoOverflow(page, name);
  await expect(
    page.getByRole('button', { name: 'Importer le catalogue et le stock' }),
  ).toBeVisible();
  await step('hub');
  await simulate(page, 'dirty', step);
  expect(await shownCounts(page)).toEqual(sets.dirty.plan);

  const wanted = sets.dirty.resolutionCases[0];
  await resolveStockLine(page, wanted.resolutions[0].line, 'Ajouter quand même ce stock');
  await expect.poll(() => shownCounts(page)).toEqual(wanted.plan);
  const conflicts = ENTITIES.reduce((n, e) => n + wanted.plan[e].conflict, 0);
  await apply(page, conflicts);
  await step('result');

  const log = await events(page);
  expect(openingQuantities(log)).toEqual(wanted.openingQuantities);
  // The date that reads both ways is not guessed: the line waits, without a date.
  const ids = articles(log);
  const waiting = log.filter(
    (e) =>
      e.type === 'stock.opening_pending' && ids.get(e.payload['productId'] as string) === 'D012',
  );
  expect(waiting.map((e) => e.payload['expiry'])).toEqual([null]);
  await expect(
    page.getByTestId('to-complete').getByRole('table').first().getByText("Galettes d'essai"),
  ).toBeVisible();
});

/** A sales export built in the test: two days, one line each. */
const salesFile = (name: string, rows: [string, string][]) => ({
  name,
  mimeType: 'text/csv',
  buffer: Buffer.from(
    [
      'Date;Code article;Désignation;Quantité;Montant TTC',
      ...rows.map(([day, amount]) => `${day} 10:00;Z1;Pain au levain de campagne;1;${amount}`),
    ].join('\n'),
  ),
});

test('the same sales file twice, then a day on which two files differ', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/?sim=1#/reception');
  await signInAsManager(page);
  await goTo(page, '#/management/import');
  const march = salesFile('ventes-mars.csv', [
    ['03/03/2025', '10,00'],
    ['04/03/2025', '20,00'],
  ]);
  const other = salesFile('ventes-mars-corrigees.csv', [['04/03/2025', '25,00']]);
  const dir = process.env['KILO_SHOTS'] ?? 'test-results/k-plt-172';
  /** No overflow at 390 px; both widths photographed. */
  const shot = async (name: string, target: Locator) => {
    for (const width of [390, 1366]) {
      await page.setViewportSize({ width, height: 800 });
      // Sliding pills follow the new width with an animation: let it end before measuring.
      await page.waitForTimeout(600);
      await target.scrollIntoViewIfNeeded();
      if (width === 390) await expectNoOverflow(page, name);
      await page.screenshot({ path: `${dir}/${name}-${width}.png` });
    }
  };
  const next = page.getByRole('button', { name: 'Continuer', exact: true });
  const simulateAgain = async () => {
    await next.click();
    await page.getByRole('button', { name: 'Simuler l’import' }).click();
    await expect(page.getByText('Simulation : rien n’est encore écrit.')).toBeVisible();
  };
  const total = (label: string) =>
    page.locator('dt', { hasText: label }).locator('xpath=following-sibling::dd[1]');
  const input = page.getByTestId('sales-wizard').locator('input[type=file]');

  await page.getByRole('button', { name: 'Importer l’historique des ventes' }).click();
  await input.setInputFiles([march, march]);
  await expect(page.getByRole('button', { name: 'Retirer ventes-mars.csv' })).toHaveCount(2);
  await simulateAgain();
  await expect(page.getByTestId('repeated-files')).toContainText('compté une seule fois');
  await expect(total('Total dans l’historique')).toHaveText(eur(30_000_000));
  await shot('01-same-file', page.getByTestId('repeated-files'));

  // Back to the files: one copy out, a file that disagrees on 4 March in.
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await page.getByRole('button', { name: 'Retirer ventes-mars.csv' }).first().click();
  await input.setInputFiles([other]);
  await expect(
    page.getByRole('button', { name: 'Retirer ventes-mars-corrigees.csv' }),
  ).toBeVisible();
  await simulateAgain();
  const overlap = page.getByTestId('overlap');
  const choice = overlap.getByLabel('Que faire pour le 04/03/2025 ?');
  await expect(choice).toHaveValue('none');
  await expect(total('Total dans l’historique')).toHaveText(eur(10_000_000));
  await expect(total('Jours laissés de côté')).toHaveText('1');
  await expect(
    page.getByRole('button', { name: 'Importer sans le jour laissé de côté' }),
  ).toBeVisible();
  await shot('02-overlap-left-out', overlap);
  await shot('03-left-out-button', page.getByTestId('left-out'));

  await choice.selectOption({ label: 'Garder seulement ventes-mars-corrigees.csv' });
  await expect(total('Total dans l’historique')).toHaveText(eur(35_000_000));
  await expect(total('Jours laissés de côté')).toHaveText('0');
  await shot('04-overlap-chosen', overlap);
  await page.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(page.getByText('Import terminé')).toBeVisible({ timeout: 60_000 });
  const log = await events(page);
  expect(count(log, 'sales_history.imported')).toBe(2);
});
