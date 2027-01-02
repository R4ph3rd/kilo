// Prices: manual entry and weighed-label settings (the « Saisie manuelle » tab of Prix).
import { click, kilo, till } from '../lib/app.mjs';
import { flow, then } from './common.mjs';

const manual =
  (data = 'full') =>
  async (page, ctx) => {
    await till(page, ctx, { data, to: 'prices' });
  };
const full = manual();
const edit = (name) => async (p) => {
  await p.locator('tbody tr', { hasText: name }).first().click();
};
const priceField = (p) => p.locator('tbody input').first();
const editing = then(full, edit('Pommes Gala'));
const floor = (p) =>
  kilo(p, (k) =>
    k.savePriceRule({
      level: 'store',
      targetMarginBps: 3500,
      floorMarginBps: 2000,
      stepMicros: 50_000,
    }),
  );
const saved = then(editing, async (p) => {
  await priceField(p).fill('3,40');
  await priceField(p).press('Enter');
  await p.getByText('Prix de « Pommes Gala » enregistré.').first().waitFor();
});

const P = 'features/pos/PricesScreen.tsx';

export default flow('prix', 'Prix', P, (add) => {
  add('vide', 'Prix', 'aucun produit', manual('none'), { section: 'Saisie manuelle' });
  add('liste', 'Prix', 'prix en vigueur', full, {
    dark: true,
    next: { stepId: 'saisie', click: 'tbody tr >> text=Pommes Gala' },
  });
  add('saisie', 'Prix', 'modification d’un prix dans le tableau', editing, {
    reveal: 'tbody input',
    next: { stepId: 'enregistre', click: 'role=button[name=/^Enregistrer/] >> nth=0' },
  });
  add('enregistre', 'Prix', 'prix enregistré', saved, {
    reveal: 'text=Prix de « Pommes Gala » enregistré.',
  });
  add(
    'plancher',
    'Prix',
    'prix sous la marge plancher refusé',
    then(full, floor, edit('Pommes Gala'), async (p) => {
      await priceField(p).fill('0,50');
      await priceField(p).press('Enter');
      await p
        .getByText(/^Prix minimal/)
        .first()
        .waitFor();
    }),
    { variantOf: 'saisie' },
  );
  add(
    'recherche-vide',
    'Prix',
    'recherche sans résultat',
    then(full, async (p) => p.getByRole('searchbox').first().fill('kiwi')),
    { variantOf: 'liste' },
  );
  add('etiquettes', 'Prix', 'réglages des étiquettes de pesée et contenants', full, {
    section: 'Étiquettes de pesée, seuils et contenants',
    reveal: 'text=Contenants (tares)',
  });
  add(
    'code-article',
    'Prix',
    'code article enregistré',
    then(full, async (p) => {
      await p.getByLabel(/^Code article de/).fill('20001');
      await click(p, 'Enregistrer le code');
      await p.getByText('Code article enregistré.').first().waitFor();
    }),
    { variantOf: 'etiquettes', reveal: 'text=Code article enregistré.' },
  );
  add(
    'seuil',
    'Prix',
    'seuil de stock bas enregistré',
    then(full, async (p) => {
      await p.getByLabel(/^Seuil de stock bas/).fill('5');
      await click(p, 'Enregistrer le seuil');
      await p.getByText('Seuil de stock bas enregistré.').first().waitFor();
    }),
    { variantOf: 'etiquettes', reveal: 'text=Seuil de stock bas enregistré.' },
  );
  add(
    'contenant',
    'Prix',
    'contenant créé',
    then(full, async (p) => {
      await p.getByLabel('Code', { exact: true }).fill('J-02');
      await p.getByLabel('Nom', { exact: true }).fill('Bocal 2 litres');
      await p.getByLabel('Tare').fill('0,640');
      await click(p, 'Créer le contenant');
      await p.getByText('Contenant créé.').first().waitFor();
    }),
    { variantOf: 'etiquettes', reveal: 'text=Contenant créé.' },
  );
});
