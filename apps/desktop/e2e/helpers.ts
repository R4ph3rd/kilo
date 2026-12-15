import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';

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
  await editor.getByRole('button', { name: 'Confirmer la ligne' }).click();
  await expect(editor).toBeHidden();
}

/** Scans one parcel; creates the product when the code is unknown. Returns true when created. */
export async function receive(
  page: Page,
  p: Parcel,
  opts: { skipLot?: boolean } = {},
): Promise<boolean> {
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
  await confirmLine(page, p.kind === 'packaged', opts.skipLot);
  return created;
}

export const MANAGER_NAME = 'Gérante';
export const MANAGER_PIN = '246802';

export async function pressPin(page: Page, pin: string) {
  for (const d of pin) await page.getByRole('button', { name: d, exact: true }).click();
}

/** Opens the app signed in as the manager: creates the account on first run, signs in after. */
export async function signInAsManager(page: Page) {
  const bootstrap = page.getByLabel('Nom du gérant');
  const signOut = page.getByRole('button', { name: 'Se déconnecter' });
  const userList = page.getByTestId('user-list');
  await expect(bootstrap.or(userList).or(signOut)).toBeVisible();
  if (await signOut.isVisible()) return;
  if (await bootstrap.isVisible()) {
    await bootstrap.fill(MANAGER_NAME);
    await page.getByRole('button', { name: 'Continuer' }).click();
    await pressPin(page, MANAGER_PIN);
    await page.getByRole('button', { name: 'Continuer' }).click();
    await pressPin(page, MANAGER_PIN);
    await page.getByRole('button', { name: 'Créer le compte' }).click();
    await expect(userList).toBeVisible();
  }
  await userList.getByRole('button', { name: new RegExp(MANAGER_NAME) }).click();
  await pressPin(page, MANAGER_PIN);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(signOut).toBeVisible();
}

/** Creates the supplier used by the receiving scenarios (the app starts empty). */
export async function createSupplier(page: Page, name = 'Terres du Sud') {
  await page.getByRole('button', { name: 'Nouveau fournisseur' }).click();
  await page.getByLabel('Nom du fournisseur').fill(name);
  await page.getByRole('button', { name: 'Créer le fournisseur' }).click();
}
