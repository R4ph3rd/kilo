/* global navigator */
// Settings: theme, users, store mentions, mobile pairing, about, trial dataset, crash screen.
import { addStaff, click, dialog, pressPin, route, synced, till } from '../lib/app.mjs';
import { envOf } from '../lib/env.mjs';
import { hang, json } from '../lib/mocks.mjs';
import { btn, flow, then } from './common.mjs';

const settings = (page, ctx) => till(page, ctx, { to: 'settings' });
/** Every local event is on the server and the panel says so: the pending count it shows is fixed. */
const uploaded = async (p) => {
  await synced(p);
  await p.getByText('synchronisé, 0 en attente.').waitFor();
};
const userForm = (p) => p.getByTestId('user-form');
const newUser = then(settings, (p) => click(p, 'Nouvel utilisateur'));
const named = async (p) => {
  await userForm(p).getByLabel('Nom').fill('Camille Durand');
  await userForm(p).getByLabel('Rôle').selectOption('cashier');
};
const submitUser = async (p) =>
  userForm(p)
    .getByRole('button', { name: /^Créer/ })
    .click();
const filled = then(newUser, named, (p) => pressPin(p, '135790'));
const mobile = (p) => p.getByTestId('mobile-setup');
const codes = (handle) => (p) => envOf(p).sync.on('/mobile-pairing-codes', handle);
const issue = (expires = '2026-06-15T07:40:00.000Z') =>
  codes((r) => json(r, { code: 'KXPR4827', storeId: 'store-kilo', expiresAt: expires }));
const showQr = async (p) => mobile(p).getByRole('button', { name: /QR/ }).click();
const qr = then(settings, issue(), showQr, async (p) =>
  p.getByTestId('mobile-countdown').waitFor(),
);
const problem = (handle) =>
  then(settings, codes(handle), showQr, async (p) =>
    mobile(p)
      .getByRole('alert')
      .first()
      .waitFor()
      .catch(() => {}),
  );
const about = (p) => p.getByTestId('about-panel');
/** The full trial store, loaded through the screen like a manager does (a few minutes of data). */
const loaded = then(
  (page, ctx) => till(page, ctx, { data: 'none', to: 'settings' }),
  async (p) => {
    envOf(p).sync.on('/v1/storefront/images', hang);
    await p
      .getByTestId('trial-panel')
      .getByRole('button', { name: /^Charger/ })
      .click();
    await dialog(p)
      .getByRole('button', { name: /^Charger/ })
      .click();
    await p.getByTestId('trial-blocker').waitFor();
    await p.getByTestId('trial-blocker').waitFor({ state: 'hidden', timeout: 240_000 });
  },
  // Thousands of events were just written: the capture must not race their upload.
  uploaded,
);

const S = 'features/settings/SettingsScreen.tsx';
const M = 'features/settings/MobileSetupPanel.tsx';
const A = 'features/settings/AboutPanel.tsx';

export default flow('reglages', 'Réglages', S, (add) => {
  add('ecran', 'Réglages', 'thème et utilisateurs', settings, {
    section: 'Utilisateurs',
    dark: true,
    next: { stepId: 'nouveau', click: btn('Nouvel utilisateur') },
  });
  add(
    'equipe',
    'Réglages',
    'plusieurs utilisateurs',
    then(
      settings,
      (p) => addStaff(p),
      (p) => addStaff(p, { name: 'Dominique Martin de la Réserve', pin: '864200' }, 'receiver'),
      uploaded,
    ),
    { variantOf: 'ecran' },
  );
  add('nouveau', 'Réglages', 'nouvel utilisateur', newUser, {
    next: { stepId: 'saisi', click: 'role=textbox[name="Nom"]' },
  });
  add('saisi', 'Réglages', 'utilisateur renseigné', filled, {
    next: { stepId: 'cree', click: '[data-testid="user-form"] >> role=button[name=/^Créer/]' },
  });
  add('erreur-nom', 'Réglages', 'nom manquant', then(newUser, submitUser), {
    variantOf: 'saisi',
    reveal: '[data-testid="user-form"]',
  });
  add('erreur-code', 'Réglages', 'code PIN trop court', then(newUser, named, submitUser), {
    variantOf: 'saisi',
    reveal: '[data-testid="user-form"]',
  });
  add('cree', 'Réglages', 'utilisateur créé', then(filled, submitUser, uploaded));
  add(
    'code',
    'Réglages',
    'changer le code PIN',
    then(settings, async (p) =>
      p
        .getByRole('button', { name: /Changer le code/ })
        .first()
        .click(),
    ),
    { variantOf: 'nouveau' },
  );
  add(
    'sombre',
    'Réglages',
    'thème sombre activé',
    then(settings, async (p) => p.getByRole('switch', { name: 'Thème sombre' }).click()),
    { source: `${S}, app/theme.ts` },
  );

  add('mobile', 'Réglages', 'associer un mobile (décision provisoire)', settings, {
    section: 'Associer un mobile',
    source: M,
    reveal: '[data-testid="mobile-setup"]',
    next: { stepId: 'mobile-qr', click: '[data-testid="mobile-setup"] >> role=button[name=/QR/]' },
  });
  add(
    'mobile-attente',
    'Réglages',
    'code demandé au serveur',
    then(settings, codes(hang), showQr),
    { source: M, variantOf: 'mobile', reveal: '[data-testid="mobile-setup"]' },
  );
  add('mobile-qr', 'Réglages', 'QR de configuration et compte à rebours', qr, {
    source: M,
    reveal: '[data-testid="mobile-setup"]',
  });
  add(
    'mobile-copie',
    'Réglages',
    'texte de configuration copié',
    then(qr, async (p) => {
      await p.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async () => {} },
          configurable: true,
        }),
      );
      await mobile(p)
        .getByRole('button', { name: /^Copier/ })
        .click();
    }),
    {
      source: M,
      variantOf: 'mobile-qr',
      reveal: '[data-testid="mobile-setup"] >> role=button[name=/^Copier/]',
    },
  );
  add(
    'mobile-copie-echec',
    'Réglages',
    'copie impossible',
    then(qr, async (p) => {
      await p.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            writeText: async () => {
              throw new Error('refused');
            },
          },
          configurable: true,
        }),
      );
      await mobile(p)
        .getByRole('button', { name: /^Copier/ })
        .click();
    }),
    {
      source: M,
      variantOf: 'mobile-qr',
      reveal: '[data-testid="mobile-setup"] >> role=button[name=/^Copier/]',
    },
  );
  add(
    'mobile-expire',
    'Réglages',
    'code expiré',
    then(settings, issue('2026-06-15T07:00:00.000Z'), showQr),
    { source: M, variantOf: 'mobile-qr', reveal: '[data-testid="mobile-setup"]' },
  );
  add(
    'mobile-hors-ligne',
    'Réglages',
    'serveur injoignable',
    problem((r) => r.abort()),
    { source: M, variantOf: 'mobile-qr', reveal: '[data-testid="mobile-setup"]' },
  );
  add(
    'mobile-refus',
    'Réglages',
    'appareil non autorisé',
    problem((r) => json(r, { error: 'forbidden' }, 403)),
    { source: M, variantOf: 'mobile-qr', reveal: '[data-testid="mobile-setup"]' },
  );
  add(
    'mobile-erreur',
    'Réglages',
    'erreur du serveur',
    problem((r) => json(r, { error: 'boom' }, 500)),
    { source: M, variantOf: 'mobile-qr', reveal: '[data-testid="mobile-setup"]' },
  );
  add(
    'mobile-dissocie',
    'Réglages',
    'caisse non associée',
    then(settings, (p) => click(p, 'Dissocier'), showQr),
    { source: M, variantOf: 'mobile-qr', reveal: '[data-testid="mobile-setup"]' },
  );

  add('a-propos', 'Réglages', 'version et construction (décision provisoire)', settings, {
    section: 'À propos',
    source: `${A}, app/version.ts`,
    reveal: '[data-testid="about-panel"]',
  });
  add(
    'a-propos-copie',
    'Réglages',
    'informations copiées',
    then(settings, async (p) => {
      await p.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async () => {} },
          configurable: true,
        }),
      );
      await about(p)
        .getByRole('button', { name: /^Copier/ })
        .click();
    }),
    {
      source: A,
      variantOf: 'a-propos',
      reveal: '[data-testid="about-panel"] >> role=button[name=/Copier|copiée/]',
    },
  );

  add(
    'essai-charge',
    'Réglages',
    'jeu d’essai chargé, comptes d’accès, photos en cours d’envoi',
    loaded,
    {
      section: 'Jeu d’essai chargé',
      source:
        'features/settings/TrialDatasetPanel.tsx, features/settings/TrialPhotosSender.tsx, features/settings/pilotFixtures.ts',
      reveal: '[data-testid="trial-panel"]',
    },
  );

  add(
    'panne',
    'Écran en erreur',
    'une section qui ne s’affiche plus',
    then(settings, async (p) => {
      await p.evaluate(() => {
        // Nothing in the app fails on demand: break a function quantities are formatted with.
        // Nothing in the app fails on demand: make the stock screen's own rendering throw once it
        // has data. Its reads and the rest of the shell still work.
        const real = Array.prototype.map;
        Array.prototype.map = function map(...args) {
          const caller = new Error().stack.split('\n')[2] ?? '';
          if (/at StockScreen /.test(caller)) throw new Error('liste illisible');
          return real.apply(this, args);
        };
      });
      await route(p, 'stock');
      await p.getByRole('alert').first().waitFor();
      // The failure is written to the technical journal: let it reach the server.
      await synced(p);
    }),
    { section: 'Erreur d’affichage', source: 'features/compliance/ErrorBoundary.tsx' },
  );
});
