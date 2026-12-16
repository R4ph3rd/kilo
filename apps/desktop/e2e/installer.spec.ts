import { expect, test, type Page, type Route } from '@playwright/test';

const SERVER = 'http://localhost:3000';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-kilo-setup-token',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

const PLAN = {
  mode: 'recommended',
  storeId: 'store-1',
  port: 3000,
  database: 'kilo',
  ownerRole: 'kilo_owner',
  appRole: 'kilo_app',
  ownerPassword: 'owner-secret-pw-0123456789',
  appPassword: 'app-secret-pw-0123456789',
  singleAccount: false,
  items: [{ id: 'plan', level: 'ok', messageKey: 'setup.plan.recommended.ok', details: {} }],
};

/** Mocked `/setup/*` API: answers like apps/server, with a failing first apply. */
async function mockSetupApi(page: Page, opts: { failFirstApply: boolean }) {
  let applies = 0;
  await page.route(`${SERVER}/setup/**`, async (route: Route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const path = new URL(req.url()).pathname;
    const json = (status: number, body: unknown) =>
      route.fulfill({
        status,
        headers: { ...CORS, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    if (path === '/setup/status') {
      return json(200, { configured: false, version: '1.0.0', setupTokenRequired: true });
    }
    if (req.headers()['x-kilo-setup-token'] !== 'good-token') {
      return json(401, { error: 'unauthorized' });
    }
    if (path === '/setup/precheck') {
      return json(200, {
        ok: true,
        items: [
          {
            id: 'connection',
            level: 'ok',
            messageKey: 'setup.check.connection.ok',
            details: { host: 'localhost' },
          },
          {
            id: 'databaseExists',
            level: 'ok',
            messageKey: 'setup.check.databaseExists.ok',
            details: { name: 'kilo', exists: false },
          },
        ],
      });
    }
    if (path === '/setup/plan') return json(200, PLAN);
    if (path === '/setup/apply') {
      applies += 1;
      if (opts.failFirstApply && applies === 1) {
        return json(500, {
          error: 'apply_failed',
          messageKey: 'setup.apply.step.failed',
          failedStep: 'migrate',
          steps: [
            { id: 'createOwnerRole', status: 'done' },
            { id: 'migrate', status: 'failed' },
          ],
        });
      }
      return json(200, {
        steps: [
          { id: 'createOwnerRole', status: 'done' },
          { id: 'migrate', status: 'done' },
        ],
        restartRequired: false,
        adminToken: 'admin-token-ABC',
        pairingCode: {
          code: 'PAIR-1234',
          storeId: 'store-1',
          expiresAt: '2026-12-17T10:00:00.000Z',
        },
        configPath: '/srv/kilo-server.json',
      });
    }
    return json(404, {});
  });
}

test('installer from the first-run screen: recommended install with a failed step retried', async ({
  page,
}) => {
  await mockSetupApi(page, { failFirstApply: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Installer le serveur du magasin' }).click();
  await expect(page.getByLabel('Adresse du serveur')).toHaveValue(SERVER);

  // The server only checks the token from the checks step on: a wrong one is explained there.
  await page.getByLabel('Code d’installation').fill('wrong');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Mot de passe administrateur').fill('admin-pw');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.getByText('Code d’installation incorrect', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Étape précédente' }).click();
  await page.getByRole('button', { name: 'Étape précédente' }).click();
  await page.getByLabel('Code d’installation').fill('good-token');
  await page.getByRole('button', { name: 'Continuer' }).click();

  await expect(page.getByLabel('Hôte')).toHaveValue('localhost');
  await expect(page.getByLabel('Port', { exact: true })).toHaveValue('5432');
  await expect(page.getByLabel('Compte administrateur')).toHaveValue('postgres');
  await page.getByLabel('Mot de passe administrateur').fill('admin-pw');
  await page.getByRole('button', { name: 'Continuer' }).click();

  await expect(page.getByText('Connexion à PostgreSQL réussie (localhost)')).toBeVisible();
  await page.getByRole('button', { name: 'Continuer' }).click();

  await expect(page.getByRole('textbox', { name: 'Mot de passe de kilo_owner' })).toHaveAttribute(
    'type',
    'password',
  );
  await expect(page.getByText('Décision provisoire')).toBeVisible();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Lancer l’installation' }).click();

  await expect(page.getByText('Étape en échec : Création des tables')).toBeVisible();
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await page.getByRole('button', { name: 'Continuer' }).click();

  await expect(page.getByText('Notez-les maintenant')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Jeton administrateur' })).toHaveValue(
    'admin-token-ABC',
  );
  await expect(page.getByRole('textbox', { name: 'Premier code d’association' })).toHaveValue(
    'PAIR-1234',
  );
  await expect(page.getByText('docs/pilot/runbook.md')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Associer cette caisse maintenant' }),
  ).toBeVisible();
});
