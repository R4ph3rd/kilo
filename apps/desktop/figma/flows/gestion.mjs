// Management: discount presets, bag tares, dynamic grid settings, online order settings.
import { click, kilo, route, till } from '../lib/app.mjs';
import { flow, then } from './common.mjs';

const management = (page, ctx) => till(page, ctx, { to: 'management' });
const withPresets = then(management, async (p) => {
  await kilo(p, (k) =>
    k.saveDiscountPresets([
      { id: 'voisin', label: 'Commerçant voisin', mode: 'percent', value: 1000 },
      { id: 'fin', label: 'Fin de marché', mode: 'percent', value: 3000 },
      { id: 'fidele', label: 'Geste fidélité', mode: 'amount', value: 2_000_000 },
    ]),
  );
  await route(p, 'management');
});
const presets = (p) => p.getByTestId('discount-presets');
const addPreset = then(withPresets, async (p) =>
  presets(p)
    .getByRole('button', { name: /^Ajouter/ })
    .click(),
);
const form = (p) => p.getByTestId('preset-form');
const bags = (p) => p.getByTestId('bag-tares');
const dyn = (p) => p.getByTestId('dynamic-settings');
const section = (name) => async (p) =>
  p
    .getByRole('group', { name: 'Rubriques de gestion' })
    .or(p.getByRole('group').first())
    .first()
    .getByRole('button', { name })
    .click();
const orderTab = then(management, section('Commandes'), async (p) =>
  p.getByTestId('order-settings').waitFor(),
);
const orderSettings = (p) => p.getByTestId('order-settings');

const P = 'features/management/DiscountPresets.tsx';
const B = 'features/management/BagTares.tsx';
const D = 'features/settings/DynamicSettings.tsx';
const O = 'features/management/OrderSettingsPanel.tsx';

export default flow('gestion', 'Gestion', 'features/management/ManagementScreen.tsx', (add) => {
  add('regles', 'Gestion', 'aucune remise prédéfinie', management, {
    section: 'Remises prédéfinies',
    source: P,
    dark: true,
    reveal: '[data-testid="discount-presets"]',
  });
  add('remises', 'Gestion', 'remises prédéfinies', withPresets, {
    source: P,
    reveal: '[data-testid="discount-presets"]',
    next: {
      stepId: 'remise-nouvelle',
      click: '[data-testid="discount-presets"] >> role=button[name=/^Ajouter/]',
    },
  });
  add('remise-nouvelle', 'Gestion', 'nouvelle remise', addPreset, {
    source: P,
    reveal: '[data-testid="preset-form"]',
  });
  add(
    'remise-erreur',
    'Gestion',
    'libellé et valeur manquants',
    then(addPreset, async (p) =>
      form(p)
        .getByRole('button', { name: /^(Valider|Ajouter|Appliquer)/ })
        .click(),
    ),
    { source: P, variantOf: 'remise-nouvelle', reveal: '[data-testid="preset-form"]' },
  );
  add(
    'remise-retiree',
    'Gestion',
    'liste enregistrée',
    then(withPresets, async (p) =>
      presets(p)
        .getByRole('button', { name: /^Enregistrer/ })
        .click(),
    ),
    { source: P, variantOf: 'remises', reveal: '[data-testid="discount-presets"]' },
  );

  add('sacs', 'Gestion', 'tares des sacs (décision provisoire)', management, {
    section: 'Tares des sacs',
    source: `${B}, features/Provisional.tsx`,
    reveal: '[data-testid="bag-tares"]',
  });
  add(
    'sacs-erreur',
    'Gestion',
    'tare invalide',
    then(management, async (p) => bags(p).getByRole('textbox').first().fill('abc')),
    { source: B, variantOf: 'sacs', reveal: '[data-testid="bag-tares"]' },
  );
  add(
    'sacs-enregistres',
    'Gestion',
    'tares enregistrées',
    then(management, async (p) =>
      bags(p)
        .getByRole('button', { name: /^Enregistrer/ })
        .click(),
    ),
    { source: B, variantOf: 'sacs', reveal: '[data-testid="bag-tares"]' },
  );

  add('dynamique', 'Gestion', 'réglages de la zone dynamique', management, {
    section: 'Zone dynamique',
    source: D,
    reveal: '[data-testid="dynamic-settings"]',
  });
  add(
    'dynamique-erreur',
    'Gestion',
    'valeur invalide',
    then(management, async (p) => dyn(p).getByRole('textbox').first().fill('abc')),
    { source: D, variantOf: 'dynamique', reveal: '[data-testid="dynamic-settings"]' },
  );
  add(
    'dynamique-poids',
    'Gestion',
    'somme des pondérations différente de 100',
    then(management, async (p) => dyn(p).getByRole('textbox').first().fill('90')),
    { source: D, variantOf: 'dynamique', reveal: '[data-testid="dynamic-settings"]' },
  );
  add(
    'dynamique-enregistre',
    'Gestion',
    'réglages enregistrés',
    then(management, async (p) =>
      dyn(p).getByRole('button', { name: 'Enregistrer les réglages' }).click(),
    ),
    { source: D, variantOf: 'dynamique', reveal: 'role=button[name="Enregistrer les réglages"]' },
  );
  add(
    'dynamique-reinit',
    'Gestion',
    'retour aux valeurs par défaut (dialogue)',
    then(management, async (p) =>
      dyn(p)
        .getByRole('button', { name: /défaut|Réinitialiser/ })
        .click(),
    ),
    { source: D },
  );

  add('commandes', 'Gestion', 'commandes en ligne désactivées', orderTab, {
    section: 'Commandes en ligne',
    source: O,
    next: {
      stepId: 'commandes-actives',
      click: '[data-testid="order-settings"] >> role=switch >> nth=0',
    },
  });
  add(
    'commandes-actives',
    'Gestion',
    'activées, aucun jour ouvert',
    then(orderTab, async (p) =>
      orderSettings(p).getByRole('switch', { name: 'Prendre les commandes en ligne' }).click(),
    ),
    { source: O },
  );
  add(
    'commandes-horaires',
    'Gestion',
    'horaires de retrait saisis',
    then(orderTab, async (p) =>
      orderSettings(p)
        .getByRole('checkbox', { name: 'Mardi' })
        .or(orderSettings(p).getByRole('switch', { name: 'Mardi' }))
        .first()
        .click(),
    ),
    {
      source: O,
      variantOf: 'commandes-actives',
      reveal: 'role=button[name="Enregistrer les horaires"]',
    },
  );
  add(
    'commandes-erreur',
    'Gestion',
    'durée de créneau invalide',
    then(
      orderTab,
      async (p) => orderSettings(p).getByLabel('Durée d’un créneau').fill('1'),
      (p) => click(p, 'Enregistrer les horaires'),
    ),
    { source: O, variantOf: 'commandes', reveal: '[data-testid="order-settings"] input >> nth=0' },
  );
  add(
    'commandes-enregistre',
    'Gestion',
    'réglages enregistrés',
    then(orderTab, (p) => click(p, 'Enregistrer les horaires')),
    { source: O, variantOf: 'commandes', reveal: 'role=button[name="Enregistrer les horaires"]' },
  );
});
