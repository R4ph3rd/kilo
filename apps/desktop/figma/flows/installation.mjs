/* global URL */
// Installation and first run: unpaired device and the guided server installer.
import { click, fillPairing, firstRun } from '../lib/app.mjs';
import { envOf, open, reset } from '../lib/env.mjs';
import { hang, json } from '../lib/mocks.mjs';
import { btn, flow, then } from './common.mjs';

const first = (page, ctx) => firstRun(page, ctx);
const pairingFails = (status, body = { error: 'x' }) =>
  then(first, async (page) => {
    const { sync } = envOf(page);
    sync.on('/pair', (route) => (status === 0 ? route.abort() : json(route, body, status)));
    await fillPairing(page);
    await click(page, 'Associer cet appareil');
    await page.getByRole('alert').first().waitFor();
  });

const OK = (id, details = {}, level = 'ok') => ({
  id,
  level,
  messageKey: `setup.check.${id}.${level}`,
  details,
});
const PRECHECK = {
  ok: [
    OK('connection', { host: 'localhost' }),
    OK('version', { major: 16, minimum: 14 }),
    OK('createRole', { account: 'postgres' }),
    OK('createDatabase', { account: 'postgres' }),
    OK('databaseExists', { name: 'kilo', exists: false }),
    OK('ownerRoleExists', { name: 'kilo_owner', exists: false }),
    OK('appRoleExists', { name: 'kilo_app', exists: false }),
    OK('port', { port: 3000 }),
  ],
};
const replaceItem = (item) => PRECHECK.ok.map((i) => (i.id === item.id ? item : i));
const EXISTING = [
  OK('connection', { host: 'localhost' }),
  OK('databaseExists', { name: 'kilo', exists: true }, 'warn'),
  OK('ownerRoleExists', { name: 'kilo_owner', exists: true }, 'warn'),
  OK('appRoleExists', { name: 'kilo_app', exists: true }, 'warn'),
];
const PLAN = {
  mode: 'recommended',
  storeId: 'store-kilo',
  port: 3000,
  database: 'kilo',
  ownerRole: 'kilo_owner',
  appRole: 'kilo_app',
  ownerPassword: 'Vg7mQ2xLr9TbN4sKd8Wc',
  appPassword: 'Hp3nZ6fJt1RyM5aCe0Ux',
  singleAccount: false,
  items: [{ id: 'plan', level: 'ok', messageKey: 'setup.plan.recommended.ok', details: {} }],
};
const STEPS = [
  'createOwnerRole',
  'createAppRole',
  'createDatabase',
  'grants',
  'migrate',
  'verifyAppendOnly',
  'writeConfig',
];
const DONE = {
  steps: STEPS.map((id) => ({ id, status: 'done' })),
  restartRequired: false,
  adminToken: 'kilo-admin-7f3c91d2e8a4',
  pairingCode: { code: 'KXPR-4821', storeId: 'store-kilo', expiresAt: '2026-06-15T10:30:00.000Z' },
  configPath: '/srv/kilo/kilo-server.json',
};
const FAILED = {
  error: 'apply_failed',
  messageKey: 'setup.apply.step.failed',
  failedStep: 'migrate',
  steps: [
    ...STEPS.slice(0, 4).map((id) => ({ id, status: 'done' })),
    { id: 'migrate', status: 'failed' },
  ],
};

/** The `/setup/*` API on localhost:3000, answering like apps/server. */
async function mockSetup(page, o) {
  let deleted = false;
  await page.route('http://localhost:3000/setup/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return json(route, {}, 200);
    const path = new URL(req.url()).pathname.slice('/setup/'.length);
    const over = o[path];
    if (over === 'hang') return hang();
    if (over) return json(route, over.body, over.status, over.headers);
    if (path === 'delete-existing') deleted = true;
    if (path === 'precheck' && deleted) return json(route, { ok: true, items: PRECHECK.ok });
    const body = {
      status: { configured: false, version: '0.1.2', setupTokenRequired: true },
      precheck: { ok: true, items: PRECHECK.ok },
      plan: PLAN,
      apply: DONE,
      'delete-existing': {
        database: { deleted: true },
        roles: [{ deleted: true }, { deleted: true }],
        config: { deleted: true },
      },
    }[path];
    return json(route, body);
  });
}

const welcome = (o = {}) =>
  then(first, async (page) => {
    await mockSetup(page, o);
    await click(page, 'Installer le serveur du magasin');
    await page.getByLabel('Code d’installation').waitFor();
  });
const typeToken = async (page) => page.getByLabel('Code d’installation').fill('inst-2026-kilo');
const next = (page) => click(page, 'Continuer');
const database = (o) =>
  then(welcome(o), typeToken, next, async (page) => page.getByLabel('Hôte').waitFor());
const typeDb = async (page) =>
  page.getByLabel('Mot de passe administrateur').fill('postgres-admin');
const checks = (o) => then(database(o), typeDb, next);
const checked = (o) => then(checks(o), async (page) => page.getByRole('list').first().waitFor());
const accounts = (o) =>
  then(checked(o), next, async (page) =>
    page
      .getByLabel(/Personnalisé|Recommandé/)
      .first()
      .waitFor()
      .catch(() => {}),
  );
const planned = (o) =>
  then(accounts(o), async (page) =>
    page
      .getByText(/notez-les|affichés une seule fois|une seule fois/i)
      .first()
      .waitFor()
      .catch(() => {}),
  );
const summary = (o) => then(planned(o), next);
const install = (o) => then(summary(o), async (page) => click(page, 'Lancer l’installation'));
const done = (o) => then(install(o), next);

const S = 'features/installer/InstallerScreen.tsx';
const F = 'features/sync/FirstRunScreen.tsx, features/sync/PairingForm.tsx';

export default flow('installation', 'Installation', F, (add) => {
  add('vide', 'Premier démarrage', 'appareil non associé', first, {
    section: 'Association de l’appareil',
    dark: true,
    next: { stepId: 'rempli', click: 'role=textbox[name="Code d’association"]' },
  });
  add(
    'rempli',
    'Premier démarrage',
    'adresse et code saisis',
    then(first, (p) => fillPairing(p)),
    {
      next: { stepId: 'accueil', click: btn('Installer le serveur du magasin') },
    },
  );
  add(
    'lan',
    'Premier démarrage',
    'adresse http du réseau local (décision provisoire)',
    then(first, (p) => fillPairing(p, 'ABCD-EFGH', 'http://192.168.1.20:3000')),
    { variantOf: 'rempli' },
  );
  add(
    'en-cours',
    'Premier démarrage',
    'association en cours',
    then(first, async (page) => {
      const { sync } = envOf(page);
      sync.on('/pair', hang);
      await fillPairing(page);
      await click(page, 'Associer cet appareil');
    }),
    { variantOf: 'rempli' },
  );
  add('code-invalide', 'Premier démarrage', 'code d’association refusé', pairingFails(400), {
    variantOf: 'rempli',
  });
  add('trop-essais', 'Premier démarrage', 'trop de tentatives', pairingFails(429), {
    variantOf: 'rempli',
  });
  add('injoignable', 'Premier démarrage', 'serveur injoignable (hors ligne)', pairingFails(0), {
    variantOf: 'rempli',
  });
  add(
    'non-securise',
    'Premier démarrage',
    'adresse non sécurisée refusée',
    then(first, async (p) => {
      await fillPairing(p, 'ABCD-EFGH', 'http://serveur.example.com');
      await click(p, 'Associer cet appareil');
      await p.getByRole('alert').first().waitFor();
    }),
    { variantOf: 'rempli' },
  );
  add(
    'adresse-invalide',
    'Premier démarrage',
    'adresse illisible',
    then(first, async (p) => {
      await fillPairing(p, 'ABCD-EFGH', 'serveur');
      await click(p, 'Associer cet appareil');
      await p.getByRole('alert').first().waitFor();
    }),
    { variantOf: 'rempli' },
  );
  add(
    'chargement',
    'Ouverture',
    'base locale en cours d’ouverture',
    async (page, ctx) => {
      await reset(page, ctx, { idb: 'hang' });
      await open(page);
      await page.getByText('Ouverture de la base locale…').waitFor();
    },
    { section: 'Ouverture de l’application', source: 'features/auth/AuthGate.tsx' },
  );
  add(
    'stockage',
    'Ouverture',
    'base locale inaccessible, réessayer',
    async (page, ctx) => {
      await reset(page, ctx, { idb: 'fail' });
      await open(page);
      await page.getByRole('alert').first().waitFor();
    },
    { variantOf: 'chargement', source: 'features/auth/StorageError.tsx' },
  );

  const o = { section: 'Installeur du serveur', source: S };
  add('accueil', 'Installeur', 'accueil, adresse et code d’installation', welcome(), {
    ...o,
    next: { stepId: 'accueil-rempli', click: 'role=textbox[name="Code d’installation"]' },
  });
  add('accueil-rempli', 'Installeur', 'accueil renseigné', then(welcome(), typeToken), {
    source: S,
    next: { stepId: 'base', click: btn('Continuer') },
  });
  add(
    'accueil-refuse',
    'Installeur',
    'adresse non sécurisée',
    then(
      welcome(),
      typeToken,
      async (p) => p.getByLabel('Adresse du serveur').fill('http://serveur.example.com'),
      next,
    ),
    { source: S, variantOf: 'accueil' },
  );
  add(
    'accueil-verification',
    'Installeur',
    'vérification du serveur en cours',
    then(welcome({ status: 'hang' }), typeToken, next),
    { source: S, variantOf: 'accueil' },
  );
  add(
    'deja-installe',
    'Installeur',
    'serveur déjà installé',
    then(
      welcome({ status: { status: 200, body: { configured: true, version: '0.1.2' } } }),
      typeToken,
      next,
      async (p) =>
        p
          .getByRole('alert')
          .first()
          .waitFor()
          .catch(() => {}),
    ),
    { source: S, variantOf: 'accueil' },
  );
  add('base', 'Installeur', 'connexion à PostgreSQL', database(), {
    source: S,
    next: { stepId: 'verif', click: btn('Continuer') },
  });
  add(
    'base-invalide',
    'Installeur',
    'connexion à PostgreSQL, port invalide',
    then(database(), async (p) => p.getByLabel('Port', { exact: true }).fill('99999')),
    { source: S, variantOf: 'base' },
  );
  add('verif-cours', 'Installeur', 'vérifications en cours', checks({ precheck: 'hang' }), {
    source: S,
    variantOf: 'verif',
  });
  add('verif', 'Installeur', 'vérifications réussies', checked(), {
    source: S,
    next: { stepId: 'comptes', click: btn('Continuer') },
  });
  add(
    'verif-alerte',
    'Installeur',
    'avertissement à confirmer',
    checked({
      precheck: {
        status: 200,
        body: {
          ok: true,
          items: replaceItem(OK('databaseExists', { name: 'kilo', exists: true }, 'warn')),
        },
      },
    }),
    { reveal: 'role=button[name="Relancer les vérifications"]', source: S, variantOf: 'verif' },
  );
  add(
    'verif-echec',
    'Installeur',
    'vérification bloquante',
    checked({
      precheck: {
        status: 200,
        body: { ok: false, items: replaceItem(OK('port', { port: 3000 }, 'fail')) },
      },
    }),
    { reveal: 'role=button[name="Relancer les vérifications"]', source: S, variantOf: 'verif' },
  );
  add(
    'code-incorrect',
    'Installeur',
    'code d’installation incorrect',
    then(checks({ precheck: { status: 401, body: { error: 'unauthorized' } } }), async (p) =>
      p.getByRole('alert').first().waitFor(),
    ),
    { source: S, variantOf: 'verif' },
  );
  add(
    'limite',
    'Installeur',
    'trop d’essais, attente imposée',
    then(
      checks({
        precheck: { status: 429, body: { error: 'too_many' }, headers: { 'retry-after': '45' } },
      }),
      async (p) => p.getByRole('alert').first().waitFor(),
    ),
    { source: S, variantOf: 'verif' },
  );
  const existing = { precheck: { status: 200, body: { ok: true, items: EXISTING } } };
  add('existant', 'Installeur', 'installation existante détectée', checked(existing), {
    reveal: 'role=button[name="Relancer les vérifications"]',
    source: S,
    variantOf: 'verif',
    next: { stepId: 'supprimer', click: btn('Repartir de zéro') },
  });
  const askDelete = then(checked(existing), (p) => click(p, 'Repartir de zéro'));
  add('supprimer', 'Installeur', 'confirmation de suppression (dialogue)', askDelete, {
    source: S,
    variantOf: 'existant',
  });
  const confirmDelete = async (p) => {
    const d = p.getByRole('dialog');
    await d.getByRole('textbox').fill('SUPPRIMER');
    await d.getByRole('button', { name: 'Supprimer définitivement' }).click();
  };
  add(
    'supprime',
    'Installeur',
    'suppression effectuée',
    then(askDelete, confirmDelete, async (p) =>
      p
        .getByRole('status')
        .first()
        .waitFor()
        .catch(() => {}),
    ),
    { source: S, variantOf: 'existant' },
  );
  add(
    'suppression-refusee',
    'Installeur',
    'suppression en échec',
    then(
      checked({ ...existing, 'delete-existing': { status: 409, body: { error: 'busy' } } }),
      (p) => click(p, 'Repartir de zéro'),
      confirmDelete,
    ),
    { reveal: 'role=button[name="Relancer les vérifications"]', source: S, variantOf: 'existant' },
  );
  add(
    'comptes-cours',
    'Installeur',
    'préparation des comptes',
    then(checked({ plan: 'hang' }), next),
    { source: S, variantOf: 'comptes' },
  );
  add('comptes', 'Installeur', 'comptes recommandés, mots de passe masqués', planned(), {
    source: S,
    next: { stepId: 'recap', click: btn('Continuer') },
  });
  add(
    'comptes-visibles',
    'Installeur',
    'mots de passe affichés',
    then(planned(), async (p) => {
      const hidden = p.getByRole('button', { name: /^Afficher/ });
      while (await hidden.count()) await hidden.first().click();
    }),
    { source: S, variantOf: 'comptes' },
  );
  const custom = then(planned(), (p) => click(p, 'Personnalisé'));
  add('comptes-perso', 'Installeur', 'comptes personnalisés, un seul compte', custom, {
    source: S,
    variantOf: 'comptes',
  });
  add(
    'comptes-perso-rempli',
    'Installeur',
    'comptes personnalisés renseignés',
    then(custom, async (p) => {
      await p
        .getByRole('textbox', { name: /compte de l’application/ })
        .fill('postgres://kilo_app:secret@localhost:5432/kilo');
      await p
        .getByRole('textbox', { name: /propriétaire/ })
        .fill('postgres://kilo_owner:secret@localhost:5432/kilo');
    }),
    { source: S, variantOf: 'comptes' },
  );
  add('recap', 'Installeur', 'récapitulatif avant installation', summary(), {
    source: S,
    next: { stepId: 'fait', click: btn('Lancer l’installation') },
  });
  add('installation-cours', 'Installeur', 'installation en cours', install({ apply: 'hang' }), {
    source: S,
    variantOf: 'fait',
  });
  add(
    'installation-echec',
    'Installeur',
    'étape en échec, réessayer',
    then(install({ apply: { status: 500, body: FAILED } }), async (p) =>
      p.getByRole('alert').first().waitFor(),
    ),
    { source: S, variantOf: 'fait' },
  );
  add(
    'fait',
    'Installeur',
    'installation réussie',
    then(install(), async (p) => p.getByRole('button', { name: 'Continuer' }).waitFor()),
    { source: S, next: { stepId: 'termine', click: btn('Continuer') } },
  );
  add('termine', 'Installeur', 'terminé, jeton et code d’association', done(), {
    source: `${S}, features/installer/SecretField.tsx`,
    next: { stepId: 'termine-echec', click: btn('Associer cette caisse maintenant') },
  });
  add(
    'termine-echec',
    'Installeur',
    'association immédiate en échec',
    then(done(), async (p) => {
      await p.route('http://localhost:3000/pair', (route) => route.abort());
      await click(p, 'Associer cette caisse maintenant');
      await p.getByRole('alert').first().waitFor();
    }),
    { source: S, variantOf: 'termine' },
  );
});
