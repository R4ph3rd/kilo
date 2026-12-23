import { expect, test } from '@playwright/test';
import { setStoreName, signInAsManager } from './helpers';

test('Conformité: guided setup opens the till, the real signing key registers, the audit is clean', async ({
  page,
}) => {
  await page.goto('/');
  await signInAsManager(page);
  // The till stays closed until the store name is set: the manager is guided.
  await page.getByRole('navigation').getByRole('button', { name: 'Vente' }).click();
  const guide = page.getByTestId('store-setup');
  await expect(guide).toBeVisible();
  await expect(guide.getByLabel('Message de pied de ticket')).toHaveValue('Merci de votre visite');
  await setStoreName(page);
  await expect(guide).toBeHidden();
  await page.getByRole('tab', { name: 'Catalogue' }).click();
  await expect(page.getByRole('heading', { name: 'Aucun produit à vendre' })).toBeVisible();

  // Real WebCrypto key in IndexedDB: registered by the first command, then the chain audits clean.
  await page.getByRole('navigation').getByRole('button', { name: 'Conformité' }).click();
  await expect(page.getByText('Enregistrée', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Lancer l’audit' }).click();
  await expect(page.getByText(/Aucune anomalie bloquante/)).toBeVisible();
  await expect(page.getByTestId('audit-signature')).toContainText('Conforme');
  // The journal holds the sign-in and the software version.
  const journal = page.getByTestId('tech-journal');
  await expect(journal.getByRole('cell', { name: 'Connexion' }).first()).toBeVisible();
  await expect(journal.getByRole('cell', { name: 'Version du logiciel' }).first()).toBeVisible();
  // Not paired with a reachable archive store here: a notice, nothing blocks.
  await expect(page.getByTestId('archives-panel')).toBeVisible();
});
