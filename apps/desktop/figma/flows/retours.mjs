// Returns and reprint.
import { click, route, scan, till } from '../lib/app.mjs';
import { keepPaper } from '../lib/env.mjs';
import { flow, then } from './common.mjs';

const list = (page, ctx) => till(page, ctx, { to: 'returns' });
const row = (page) => page.locator('tbody tr').first();
const open = then(list, async (p) => {
  await row(p).click();
  await p.getByRole('region', { name: /^Retour du ticket/ }).waitFor();
});
const selected = then(open, async (p) =>
  p
    .getByRole('region', { name: /^Retour du ticket/ })
    .getByRole('checkbox')
    .first()
    .check(),
);
const selector = (p) => p.getByRole('region', { name: /^Retour du ticket/ });
const refund = async (p) => {
  await selector(p)
    .getByRole('button', { name: /^Rembourser/ })
    .click();
  await p
    .getByTestId('returns-feedback')
    .getByText(/Retour enregistré/)
    .waitFor();
};

const R = 'features/pos/ReturnsScreen.tsx';

export default flow('retours', 'Retours', R, (add) => {
  add('liste', 'Retours', 'tickets du jour', list, {
    section: 'Retrouver un ticket',
    dark: true,
    next: { stepId: 'ticket', click: 'tbody tr >> nth=0' },
  });
  add(
    'vide',
    'Retours',
    'aucun ticket pour ce numéro',
    then(list, async (p) => p.getByRole('searchbox', { name: 'N° du ticket' }).fill('999')),
    { variantOf: 'liste' },
  );
  add(
    'jour-vide',
    'Retours',
    'aucune vente aujourd’hui',
    (page, ctx) => till(page, ctx, { data: 'catalogue', to: 'returns' }),
    { variantOf: 'liste' },
  );
  add(
    'code-refuse',
    'Retours',
    'code scanné qui n’est pas un ticket',
    then(list, async (p) => {
      await scan(p, '3760000000017');
      await p.getByText('Ce code n’est pas un ticket.').waitFor();
    }),
    { variantOf: 'liste' },
  );
  add('ticket', 'Retours', 'lignes du ticket, rien de sélectionné', open, {
    section: 'Rembourser',
    next: { stepId: 'selection', click: 'role=checkbox >> nth=0' },
  });
  add('selection', 'Retours', 'ligne sélectionnée, montant à rembourser', selected, {
    next: { stepId: 'enregistre', click: 'role=button[name=/^Rembourser/]' },
  });
  add('enregistre', 'Retours', 'retour enregistré, confirmation', then(selected, refund));
  add(
    'deja',
    'Retours',
    'ligne déjà remboursée',
    then(selected, refund, async (p) => {
      await route(p, 'returns');
      await row(p).click();
      await selector(p).waitFor();
    }),
    { variantOf: 'ticket' },
  );
  add(
    'duplicata',
    'Ticket',
    'duplicata du ticket envoyé à l’impression',
    then(open, keepPaper, async (p) => {
      await click(p, 'Imprimer un duplicata');
      await p.locator('#root[data-figma-printed]').waitFor();
    }),
    {
      section: 'Duplicata',
      source: 'features/pos/TicketPrintView.tsx, features/pos/ReturnsScreen.tsx',
    },
  );
  add(
    'bloques',
    'Retours',
    'caisse bloquée sans clé de signature',
    (page, ctx) => till(page, ctx, { data: 'none', to: 'returns', flags: { noSigner: true } }),
    { variantOf: 'liste', source: 'features/pos/TillLocked.tsx' },
  );
});
