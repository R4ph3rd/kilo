import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

interface Parcel {
  product: string;
  kind: 'packaged' | 'produce' | 'bulk';
  code_type: string;
  raw_code: string;
}

// Imported at test time from the shared analytics fixture (readable codes only).
const parcels: Parcel[] = (
  JSON.parse(
    readFileSync(resolve(process.cwd(), '../../analytics/fixtures/parcels_sample.json'), 'utf8'),
  ) as Parcel[]
)
  .filter((p) => p.raw_code !== '')
  .slice(0, 20);

const KIND_LABEL = { packaged: 'Préemballé', produce: 'Fruits et légumes', bulk: 'Vrac' } as const;
const GS = '\x1d';

/** Types a code like a HID scanner: back-to-back keys, Ctrl+] for GS, then Enter. */
async function scan(page: Page, code: string) {
  const parts = code.split(GS);
  for (const [i, part] of parts.entries()) {
    if (i > 0) await page.keyboard.press('Control+]');
    await page.keyboard.type(part);
  }
  await page.keyboard.press('Enter');
}

async function openDelivery(page: Page, number: string) {
  await page.getByLabel('Fournisseur', { exact: true }).selectOption('Terres du Sud');
  await page.getByLabel('N° du bon de livraison').fill(number);
  await page.getByRole('button', { name: 'Ouvrir la réception' }).click();
  await expect(page.getByLabel('Code scanné')).toBeVisible();
}

async function confirmLine(page: Page, packaged: boolean) {
  const editor = page.getByTestId('line-editor');
  const lot = editor.getByLabel('N° de lot');
  if ((await lot.inputValue()) === '') await lot.fill(`INT-${Date.now() % 100000}`);
  const dlc = editor.getByLabel('DLC / DDM');
  if (packaged && (await dlc.inputValue()) === '') await dlc.fill('31/12/2027');
  await editor.getByRole('button', { name: 'Confirmer la ligne' }).click();
  await expect(editor).toBeHidden();
}

/** Scans one parcel; creates the product when the code is unknown. Returns true when created. */
async function receive(page: Page, p: Parcel): Promise<boolean> {
  await scan(page, p.raw_code);
  const form = page.getByTestId('product-form');
  const editor = page.getByTestId('line-editor');
  await expect(form.or(editor)).toBeVisible();
  let created = false;
  if (await form.isVisible()) {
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
  await confirmLine(page, p.kind === 'packaged');
  return created;
}

test('receive 20 parcels by scanner, validate, find them in the register, then recognise them', async ({
  page,
}) => {
  // Open Food Facts is unreachable on purpose: unknown codes fall through to manual creation.
  await page.route(/openfoodfacts\.org/, (route) => route.abort());
  await page.goto('/#/reception');

  // A supplier is created inline: the app starts empty.
  await page.getByRole('button', { name: 'Nouveau fournisseur' }).click();
  await page.getByLabel('Nom du fournisseur').fill('Terres du Sud');
  await page.getByRole('button', { name: 'Créer le fournisseur' }).click();

  const started = Date.now();
  await openDelivery(page, 'BL-E2E-1');
  let created = 0;
  for (const p of parcels) if (await receive(page, p)) created++;
  expect(created).toBeGreaterThan(0);
  await expect(page.locator('caption', { hasText: 'Lignes de la réception (20)' })).toBeVisible();
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText('20 lots créés, 20 étiquettes en file')).toBeVisible();
  const elapsedMs = Date.now() - started;
  console.log(`receiving: 20 parcels entered and validated in ${(elapsedMs / 1000).toFixed(1)} s`);
  expect(elapsedMs).toBeLessThan(5 * 60 * 1000);

  await page.getByRole('navigation').getByRole('button', { name: 'Registre' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(20);

  // Second delivery: every code is now an alias, no product is created.
  await page.getByRole('navigation').getByRole('button', { name: 'Réception' }).click();
  await openDelivery(page, 'BL-E2E-2');
  for (const p of parcels) {
    await scan(page, p.raw_code);
    await expect(page.getByTestId('line-editor')).toBeVisible();
    await expect(page.getByTestId('product-form')).toHaveCount(0);
    await expect(page.getByTestId('line-editor').getByText('Code connu')).toBeVisible();
    await confirmLine(page, p.kind === 'packaged');
  }
  await page.getByRole('button', { name: 'Valider la réception' }).click();
  await expect(page.getByText('20 lots créés, 20 étiquettes en file')).toBeVisible();

  await page.getByRole('navigation').getByRole('button', { name: 'Registre' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(40);
});
