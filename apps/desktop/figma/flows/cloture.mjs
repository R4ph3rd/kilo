// Day closing (Z).
import { click, dialog, till } from '../lib/app.mjs';
import { flow, then } from './common.mjs';

const closing =
  (opts = {}) =>
  (page, ctx) =>
    till(page, ctx, { to: 'closing', ...opts });
const full = closing();
const count = async (p) => {
  for (const key of ['7', '2', ',', '5', '0']) await click(p, key);
};
const ask = then(full, count, async (p) => p.getByRole('button', { name: /^Clôturer/ }).click());
const confirm = async (p) => click(dialog(p), 'Clôturer');
const done = then(ask, confirm, async (p) =>
  p
    .getByTestId('closing-feedback')
    .getByText(/Clôture Z du/)
    .waitFor(),
);

const S = 'features/pos/ClosingScreen.tsx';

export default flow('cloture', 'Clôture Z', S, (add) => {
  add('journee', 'Clôture Z', 'journée en cours, espèces à compter', full, {
    dark: true,
    next: { stepId: 'comptees', click: 'role=button[name="7"]' },
  });
  add('comptees', 'Clôture Z', 'espèces comptées, écart affiché', then(full, count), {
    reveal: 'role=button[name=/^Clôturer/]',
    next: { stepId: 'confirmation', click: 'role=button[name=/^Clôturer/]' },
  });
  add('confirmation', 'Clôture Z', 'confirmation (dialogue)', ask, {
    next: { stepId: 'close', click: 'role=dialog >> role=button[name="Clôturer"]' },
  });
  add('close', 'Clôture Z', 'journée clôturée', done);
  add('retard', 'Clôture Z', 'Z d’un jour précédent non fait', closing({ lateZ: true }), {
    variantOf: 'journee',
  });
  add(
    'dernier',
    'Clôture Z',
    'aucune activité depuis le dernier Z',
    closing({ todaySales: false }),
    { variantOf: 'journee' },
  );
  add(
    'bloquee',
    'Clôture Z',
    'caisse bloquée sans clé de signature',
    closing({ data: 'none', flags: { noSigner: true } }),
    { variantOf: 'journee', source: 'features/pos/TillLocked.tsx' },
  );
});
