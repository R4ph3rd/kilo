// Figma scenarios of the server launcher (docs/plans/figma-screens/plan.md, « Scenario contract »).
// Inventory: docs/design-system/screens/launcher.md. `screens` names the app components shown,
// `view` the state badge, `error` the title key of model.ts (coverage.test.mjs reads them).
import { exit, freeze, live, open, settle, startThen, toTop } from './drive.mjs';
import { mockPayloads, serveLauncher } from './serve.mjs';
import { link } from './links.mjs';

export const app = { id: 'server-launcher', title: 'Lanceur serveur', order: 40 };

export const VIEWPORTS = [{ name: 'Window', width: 960, height: 640 }];

export async function start() {
  live.mock = await mockPayloads();
  const server = await serveLauncher();
  live.url = server.url;
  return { baseURL: server.url, stop: server.stop };
}

const testid = (id) => `[data-testid="${id}"]`;
const inDialog = (name) => `role=dialog >> role=button[name="${name}"s]`;

const step = (id, state, view, go, { next, error, screens = [] } = {}) => ({
  id: `launcher.${id}`,
  title: 'Kilo Serveur',
  state,
  view,
  error,
  screens: ['App', ...screens],
  viewports: VIEWPORTS,
  go,
  ...(next ? { next: { stepId: `launcher.${next[0]}`, click: next[1] } } : {}),
});

const stopped = (page) => open(page);

/** Server answering with a status of the mock (`setup` or `running`), changed by `over`. */
const served =
  (kind, over = {}, opts = {}) =>
  async (page) => {
    await open(page, opts);
    await startThen(page, { ...live.mock[kind], ...over });
    await page.getByTestId('stop-button').waitFor();
    await toTop(page);
  };

const failed =
  (payload, { stderr, details = false, reinstall = false } = {}) =>
  async (page) => {
    await open(page);
    const error = typeof payload === 'function' ? payload() : payload;
    await startThen(page, error);
    await exit(page, 1, stderr ?? [error.message, 'Error: server exited']);
    await page.getByTestId('error-banner').waitFor();
    if (details) {
      await page.locator('summary').click();
      await page
        .getByText(stderr?.length === 0 ? 'Aucun message du serveur.' : 'Error: server exited')
        .waitFor();
    }
    if (reinstall) {
      await page.getByTestId('reinstall-button').click();
      await page.getByRole('dialog').waitFor();
      await settle(page);
    } else await toTop(page);
  };

const error = (code, message) => ({ type: 'error', code, message });
const DB_MISSING = error('3D000', 'database "kilo" does not exist');
const PG_LOGIN = error('28P01', 'password authentication failed for user "kilo_app"');
const GENERIC = error('XX000', 'unexpected internal error');

/** A copy button pressed on the setup screen; the confirmation stays. */
const copied = (button, message, opts) => async (page) => {
  await served('setup', {}, opts)(page);
  await freeze(page);
  await page.getByTestId(button).click();
  await page.getByText(message).waitFor();
  await settle(page);
};

const FLOWS = [
  {
    id: 'launcher.server',
    title: 'Lanceur serveur',
    order: 40,
    steps: [
      step('stopped', 'arrêté', 'stopped', stopped, {
        next: ['starting', testid('start-button')],
      }),
      step('invalidPort', 'arrêté, port invalide', 'stopped', async (page) => {
        await open(page);
        await page.getByLabel(/Port/).fill('99999');
        await toTop(page);
      }),
      step('starting', 'démarrage', 'starting', async (page) => {
        await open(page);
        await page.getByTestId('start-button').click();
        await page.getByText('Démarrage').waitFor();
        await toTop(page);
      }),
      step('setup', 'installation à terminer, code masqué', 'setup', served('setup'), {
        screens: ['CopyRow', 'SetupToken'],
        next: ['tokenShown', testid('token-toggle')],
      }),
      step(
        'tokenShown',
        'installation à terminer, code affiché',
        'setup',
        async (page) => {
          await served('setup')(page);
          await page.getByTestId('token-toggle').click();
          await toTop(page);
        },
        { screens: ['CopyRow', 'SetupToken'], next: ['tokenCopied', testid('token-copy')] },
      ),
      step(
        'tokenCopied',
        'code d’installation copié',
        'setup',
        copied('token-copy', 'Code d’installation copié'),
        { screens: ['CopyRow', 'SetupToken'] },
      ),
      step(
        'addressCopied',
        'adresse copiée',
        'setup',
        copied('address-primary-copy', 'Adresse copiée'),
        { screens: ['CopyRow', 'SetupToken'] },
      ),
      step(
        'copyFailed',
        'copie impossible',
        'setup',
        copied('address-primary-copy', 'Copie impossible', { copyFails: true }),
        { screens: ['CopyRow', 'SetupToken'] },
      ),
      step('running', 'en service', 'running', served('running'), {
        screens: ['CopyRow'],
      }),
      step(
        'runningSeveralAddresses',
        'en service, plusieurs adresses',
        'running',
        served('running', {
          lanUrls: ['http://192.168.1.42:3000', 'http://10.0.0.5:3000'],
          otherAddresses: ['100.64.0.7', '169.254.10.20'],
        }),
        { screens: ['CopyRow'] },
      ),
      step(
        'runningLocalOnly',
        'en service, sans réseau local',
        'running',
        served('running', { lanUrls: [], otherAddresses: [] }),
        { screens: ['CopyRow'], next: ['stopped', testid('stop-button')] },
      ),
      step(
        'closeConfirm',
        'fermeture demandée (dialogue)',
        'running',
        async (page) => {
          await served('running')(page);
          await page.evaluate('window.__figma.close()');
          await page.getByRole('dialog').waitFor();
          await settle(page);
        },
        { screens: ['CopyRow'], next: ['running', inDialog('Rester')] },
      ),
      step(
        'runningWithMessages',
        'en service, messages du serveur (détails ouverts)',
        'running',
        async (page) => {
          await open(page, {
            running: true,
            status: live.mock.running,
            stderr: ['Sauvegarde automatique non configurée'],
          });
          await page.locator('summary').click();
          await page.getByText('Sauvegarde automatique non configurée').waitFor();
          await toTop(page);
        },
        { screens: ['CopyRow'] },
      ),
      step(
        'errorPort',
        'port déjà occupé',
        'error',
        failed(() => live.mock.errorPort),
        {
          error: 'launcher.error.portInUse',
          next: ['starting', testid('start-button')],
        },
      ),
      step(
        'errorPostgres',
        'PostgreSQL introuvable',
        'error',
        failed(() => live.mock.errorDb),
        { error: 'launcher.error.postgres' },
      ),
      step(
        'errorDetails',
        'erreur, détails ouverts',
        'error',
        failed(() => live.mock.errorDb, { details: true }),
        { error: 'launcher.error.postgres' },
      ),
      step('errorDbMissing', 'base de données introuvable', 'error', failed(DB_MISSING), {
        error: 'launcher.error.dbMissing',
        next: ['reinstallConfirm', testid('reinstall-button')],
      }),
      step('errorPgLogin', 'compte Kilo refusé', 'error', failed(PG_LOGIN), {
        error: 'launcher.error.pgLogin',
        next: ['reinstallConfirm', testid('reinstall-button')],
      }),
      step(
        'reinstallConfirm',
        'réinstallation (dialogue)',
        'error',
        failed(DB_MISSING, { reinstall: true }),
        { error: 'launcher.error.dbMissing', next: ['starting', inDialog('Réinstaller')] },
      ),
      step(
        'errorStart',
        'démarrage impossible, détails vides',
        'error',
        async (page) => {
          await open(page, { startFails: true });
          await page.getByTestId('start-button').click();
          await page.getByTestId('error-banner').waitFor();
          await page.locator('summary').click();
          await page.getByText('Aucun message du serveur.').waitFor();
          await toTop(page);
        },
        { error: 'launcher.error.start' },
      ),
      step(
        'errorExited',
        'arrêt inattendu',
        'error',
        async (page) => {
          await served('running')(page);
          await exit(page, 1, ['Error: server exited']);
          await page.getByTestId('error-banner').waitFor();
          await toTop(page);
        },
        { error: 'launcher.error.exited' },
      ),
      step('errorGeneric', 'autre erreur, avec code', 'error', failed(GENERIC), {
        error: 'launcher.error.generic',
      }),
    ],
  },
];

export const flows = link(FLOWS);
