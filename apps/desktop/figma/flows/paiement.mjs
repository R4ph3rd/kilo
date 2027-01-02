// Payment: methods, cash and change, partial payments, printed ticket.
import { click, dialog } from '../lib/app.mjs';
import { keepPaper } from '../lib/env.mjs';
import { btn, flow, then } from './common.mjs';
import { withBasket } from './vente.mjs';

const view = (p) => p.getByTestId('payment-view');
const toPay = then(withBasket, async (p) => p.getByRole('button', { name: /^Encaisser/ }).click());
const method = (name) => async (p) =>
  view(p)
    .getByRole('group', { name: 'Mode de paiement' })
    .getByRole('button', { name, exact: true })
    .click();
const keys = async (scope, digits) => {
  for (const k of digits) await scope.getByRole('button', { name: k, exact: true }).click();
};
const printOn = async (p) => view(p).getByRole('switch', { name: 'Imprimer le ticket' }).check();
const split = then(toPay, (p) => click(view(p), 'Paiement partiel'));
const splitTyped = then(split, async (p) => {
  await click(dialog(p), 'Carte');
  await keys(dialog(p), '10');
});
const partial = then(splitTyped, async (p) =>
  dialog(p)
    .getByRole('button', { name: /^Ajouter/ })
    .click(),
);
const cashExact = then(toPay, (p) => click(view(p), 'Compte juste'));
const cashOver = then(toPay, (p) => keys(view(p), '20'));
const validate = (label) => async (p) => {
  await click(view(p), label);
  await p
    .getByTestId('sale-feedback')
    .getByText(/validé/)
    .waitFor();
};
const printed = then(
  toPay,
  keepPaper,
  printOn,
  (p) => click(view(p), 'Compte juste'),
  async (p) => {
    await click(view(p), 'Valider le ticket');
    await p.locator('#root[data-figma-printed]').waitFor();
  },
);

const V = 'features/pos/PaymentView.tsx';

export default flow('paiement', 'Paiement', V, (add) => {
  add('especes', 'Paiement', 'espèces, montant reçu à saisir', toPay, {
    section: 'Espèces',
    dark: true,
    next: { stepId: 'especes-recu', click: 'role=button[name="Compte juste"]' },
  });
  add('especes-recu', 'Paiement', 'espèces, rendu de monnaie', cashOver, {
    next: { stepId: 'valide-rendu', click: btn('Valider le ticket') },
  });
  add('especes-juste', 'Paiement', 'espèces, compte juste', cashExact, {
    variantOf: 'especes-recu',
  });
  add(
    'especes-insuffisant',
    'Paiement',
    'espèces insuffisantes, validation impossible',
    then(toPay, (p) => keys(view(p), '5')),
    { variantOf: 'especes-recu' },
  );
  add(
    'valide-rendu',
    'Vente',
    'ticket validé avec rendu',
    then(cashOver, validate('Valider le ticket')),
    { source: 'features/pos/SaleScreen.tsx' },
  );
  add('carte', 'Paiement', 'carte', then(toPay, method('Carte')), {
    section: 'Carte et chèque',
    next: { stepId: 'valide', click: btn('Paiement accepté') },
  });
  add('cheque', 'Paiement', 'chèque', then(toPay, method('Chèque')), { variantOf: 'carte' });
  add(
    'valide',
    'Vente',
    'ticket validé, prêt pour le suivant',
    then(toPay, method('Carte'), validate('Paiement accepté')),
    { source: 'features/pos/SaleScreen.tsx' },
  );
  add('partiel', 'Paiement', 'paiement partiel, montant à saisir (dialogue)', split, {
    section: 'Paiement partiel',
    next: { stepId: 'partiel-saisi', click: 'role=dialog >> role=button[name="1"]' },
  });
  add('partiel-saisi', 'Paiement', 'paiement partiel saisi (dialogue)', splitTyped, {
    next: { stepId: 'partiel-reste', click: 'role=dialog >> role=button[name=/^Ajouter/]' },
  });
  add(
    'partiel-trop',
    'Paiement',
    'montant partiel trop élevé',
    then(split, (p) => keys(dialog(p), '99')),
    { variantOf: 'partiel-saisi' },
  );
  add('partiel-reste', 'Paiement', 'reste à payer après un paiement partiel', partial);
  add('impression', 'Paiement', 'impression du ticket demandée', then(toPay, printOn), {
    section: 'Ticket imprimé',
    next: { stepId: 'ticket', click: 'role=button[name="Compte juste"]' },
  });
  add('ticket', 'Ticket', 'ticket de caisse envoyé à l’impression', printed, {
    source: 'features/pos/TicketPrintView.tsx, features/pos/receipt.ts, app/print.tsx',
  });
});
