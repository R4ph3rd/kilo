// Manager account (bootstrap) and sign-in.
import {
  CASHIER,
  click,
  createManager,
  MANAGER,
  paired,
  pressPin,
  signOut,
  till,
  addStaff,
} from '../lib/app.mjs';
import { btn, btnRe, flow, then } from './common.mjs';

const boot = (page, ctx) => paired(page, ctx);
const name = async (p) => p.getByLabel('Nom du gérant').fill(MANAGER.name);
const next = (p) => click(p, 'Continuer');
const pin = (v) => (p) => pressPin(p, v);
const pinStep = then(boot, name, next);
const confirmStep = then(pinStep, pin(MANAGER.pin), next);
const signin = then(boot, createManager);
const team = async (page, ctx) => {
  await till(page, ctx, { data: 'none', to: null });
  await addStaff(page);
  await addStaff(page, { name: 'Dominique Martin de la Réserve', pin: '864200' }, 'receiver');
  await signOut(page);
};
const pick = (who) => async (p) =>
  p
    .getByTestId('user-list')
    .getByRole('button', { name: new RegExp(who) })
    .click();
const wrong = async (p) => {
  await pressPin(p, '000000');
  await click(p, 'Se connecter');
  await p.getByRole('alert').first().waitFor();
};

export default flow(
  'connexion',
  'Connexion',
  'features/auth/BootstrapScreen.tsx, features/auth/PinPad.tsx',
  (add) => {
    add('compte', 'Compte gérant', 'nom à saisir', boot, {
      section: 'Création du compte gérant',
      next: { stepId: 'compte-nom', click: 'role=textbox[name="Nom du gérant"]' },
    });
    add('compte-nom-manquant', 'Compte gérant', 'nom obligatoire', then(boot, next), {
      variantOf: 'compte',
    });
    add('compte-nom', 'Compte gérant', 'nom saisi', then(boot, name), {
      next: { stepId: 'pin', click: btn('Continuer') },
    });
    add('pin', 'Compte gérant', 'choix du code PIN', pinStep, {
      next: { stepId: 'pin-saisi', click: btn('1') },
    });
    add('pin-saisi', 'Compte gérant', 'code PIN saisi, masqué', then(pinStep, pin(MANAGER.pin)), {
      next: { stepId: 'confirmation', click: btn('Continuer') },
    });
    add('pin-court', 'Compte gérant', 'code PIN trop court', then(pinStep, pin('12'), next), {
      variantOf: 'pin',
    });
    add('confirmation', 'Compte gérant', 'confirmation du code PIN', confirmStep, {
      next: { stepId: 'connexion', click: btn('Créer le compte') },
    });
    add(
      'difference',
      'Compte gérant',
      'codes différents',
      then(confirmStep, pin('111111'), (p) => click(p, 'Créer le compte')),
      { variantOf: 'confirmation' },
    );

    const s = 'features/auth/SignInScreen.tsx';
    add('connexion', 'Connexion', 'un seul utilisateur, déjà choisi', signin, {
      source: s,
      section: 'Connexion',
      dark: true,
      next: { stepId: 'code', click: btn('2') },
    });
    add('code', 'Connexion', 'code saisi', then(signin, pin(MANAGER.pin)), {
      source: s,
      next: { stepId: 'equipe', click: btn('Se connecter') },
    });
    add('equipe', 'Connexion', 'plusieurs utilisateurs, noms longs', team, {
      source: s,
      next: { stepId: 'equipe-choix', click: btnRe(CASHIER.name) },
    });
    add('equipe-choix', 'Connexion', 'utilisateur choisi', then(team, pick(CASHIER.name)), {
      source: s,
    });
    add('code-faux', 'Connexion', 'code PIN incorrect, essais restants', then(signin, wrong), {
      source: s,
      variantOf: 'code',
    });
    add(
      'verrouille',
      'Connexion',
      'verrouillée après cinq essais',
      then(signin, async (p) => {
        for (let i = 0; i < 5; i++) {
          await pressPin(p, '000000');
          await click(p, 'Se connecter');
          await p.waitForTimeout(250);
        }
        await p.getByText('Connexion verrouillée').waitFor();
      }),
      { source: s, variantOf: 'code' },
    );
    add(
      'refuse',
      'Accès refusé',
      'section réservée au gérant',
      async (page, ctx) => {
        await till(page, ctx, { data: 'none', as: CASHIER, to: 'management' });
        await page
          .getByRole('heading')
          .first()
          .waitFor()
          .catch(() => {});
      },
      { source: 'App.tsx, app/access.ts', section: 'Droits d’accès' },
    );
  },
);
