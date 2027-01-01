// Traceability register: forward and upward searches, lot trace, export, print.
import { click, till } from '../lib/app.mjs';
import { keepPaper } from '../lib/env.mjs';
import { flow, then } from './common.mjs';

const register =
  (data = 'full') =>
  (page, ctx) =>
    till(page, ctx, { data, to: 'register' });
const full = register();
const trace = then(full, async (p) => {
  await p.locator('tbody tr', { hasText: 'Riz complet' }).first().click();
  await p.getByTestId('lot-trace').waitFor();
});
const upward = then(full, async (p) =>
  p
    .getByRole('group', { name: 'Mode de recherche' })
    .getByRole('button', { name: 'Recherche montante' })
    .click(),
);
const pick = (name, day) => async (p) => {
  await p.getByLabel('Produit vendu').selectOption({ label: name });
  await p.getByLabel('Jour de vente').fill(day);
  await click(p, 'Rechercher les lots');
};

const S = 'features/register/RegisterScreen.tsx';

export default flow('registre', 'Registre', S, (add) => {
  add('lots', 'Registre', 'lots reçus', full, {
    section: 'Registre',
    dark: true,
    next: { stepId: 'lot', click: 'tbody tr >> text=Riz complet' },
  });
  add('vide', 'Registre', 'registre vide', register('none'), { variantOf: 'lots' });
  add(
    'filtre',
    'Registre',
    'filtre par numéro de lot sans résultat',
    then(full, async (p) =>
      p
        .getByRole('searchbox', { name: 'Numéro de lot' })
        .or(p.getByPlaceholder('Numéro de lot'))
        .first()
        .fill('ZZZ'),
    ),
    { variantOf: 'lots' },
  );
  add('lot', 'Registre', 'traçabilité d’un lot (dialogue)', trace);
  add(
    'impression',
    'Registre imprimé',
    'registre envoyé à l’impression',
    then(full, keepPaper, async (p) => {
      await click(p, 'Imprimer');
      await p.locator('#root[data-figma-printed]').waitFor();
    }),
  );
  add('montante', 'Recherche montante', 'produit et jour à choisir', upward, {
    section: 'Recherche montante',
  });
  add(
    'montante-resultat',
    'Recherche montante',
    'lots vendus ce jour',
    then(upward, pick('Riz complet', '2026-06-15')),
  );
  add(
    'montante-vide',
    'Recherche montante',
    'aucune vente ce jour',
    then(upward, pick('Flocons d’avoine', '2026-06-15')),
    { variantOf: 'montante-resultat' },
  );
});
