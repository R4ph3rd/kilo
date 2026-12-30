import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { holdWrites, twoTaps } from '../../test/held';
import { makeStore, renderApp, seedKilo } from '../../test/helpers';

/** Review round 1 (F1, F5) and the write lock on « à compléter ». */

const wait = { timeout: 5000 };
const csv = (name: string, rows: string[]) =>
  new File([rows.join('\n')], name, { type: 'text/csv' });
const SUPPLIERS = csv('fournisseurs.csv', ['Code fournisseur;Raison sociale', 'F1;Terres du Sud']);
const PRODUCTS = csv('produits.csv', [
  'Code article;Désignation;Unité;Prix TTC',
  'A2;Confiture de figues;pièce;4,50',
]);
const STOCK = csv('stock.csv', ['Code article;Quantité', 'A2;3']);

beforeEach(() => localStorage.clear());

const flagged = (...ids: string[]) => {
  for (const id of ids)
    expect(screen.queryAllByTestId(`provisional-${id}`).length, id).toBeGreaterThan(0);
};
const click = async (user: UserEvent, name: string) =>
  user.click(await screen.findByRole('button', { name }, wait));

/** A catalogue with one packaged product whose opening stock waits for its lot and date. */
async function importCatalogue(user: UserEvent) {
  await click(user, t('import.catalogue.open'));
  flagged('m102', 'm108');
  for (const [slot, file] of [
    ['suppliers', SUPPLIERS],
    ['products', PRODUCTS],
    ['stock', STOCK],
  ] as const) {
    const picker = within(screen.getByTestId(`file-${slot}`));
    await user.upload(
      picker.getByLabelText(t(`import.files.${slot}`), { selector: 'input' }),
      file,
    );
    await picker.findByRole('button', { name: t('import.files.remove', { name: file.name }) });
  }
  await click(user, t('import.next'));
  await click(user, t('import.next'));
  await click(user, t('import.preview.simulate'));
  await screen.findByTestId('import-defaults', {}, wait);
  flagged('m102', 'm107', 'm108');
  await user.click(
    screen.getByLabelText(t('import.defaults.confirm', { vat: t('import.vat', { rate: '5,5' }) })),
  );
  await click(user, t('import.apply'));
  await screen.findByText(t('import.result.done'), {}, wait);
}

async function setup() {
  const user = userEvent.setup();
  const store = makeStore();
  renderApp(store, 'management/import' as 'management');
  await importCatalogue(user);
  return { user, store };
}

const stockMoves = async (store: ReturnType<typeof makeStore>) =>
  (await store.all()).filter((e) => e.type === 'stock.moved').length;

async function lotDialog(user: UserEvent, date: string) {
  await click(user, t('import.todo.stock.open'));
  const dialog = within(screen.getByRole('dialog'));
  await user.type(dialog.getByLabelText(t('import.field.lotNumber')), 'L1');
  await user.type(dialog.getByLabelText(t('import.todo.stock.date')), date);
  return dialog;
}

describe('provisional decisions on the import screens (F5)', () => {
  it('flags the hub, files, report, result, list, lot dialog and sales screens', async () => {
    const user = userEvent.setup();
    renderApp(makeStore(), 'management/import' as 'management');
    await screen.findByRole('button', { name: t('import.catalogue.open') }, wait);
    flagged('m102', 'm1010');
    await importCatalogue(user);
    flagged('m102', 'm107', 'm108');
    const list = within(screen.getByTestId('to-complete'));
    expect(list.getAllByTestId(/^provisional-m10(2|7|8)$/).length).toBeGreaterThanOrEqual(3);
    await click(user, t('import.todo.stock.open'));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByTestId('provisional-m102')).toBeInTheDocument();
    expect(dialog.getByTestId('provisional-m108')).toBeInTheDocument();
  });

  it('flags the sales import from the files to the report', async () => {
    const user = userEvent.setup();
    renderApp(makeStore(), 'management/import' as 'management');
    await click(user, t('import.sales.open'));
    flagged('m1010');
    const file = csv('mars.csv', [
      'Date;Code article;Désignation;Quantité;Montant TTC',
      '03/03/2025 10:15;A1;Lentilles;1;9,45',
    ]);
    await user.upload(screen.getByLabelText(t('import.files.sales'), { selector: 'input' }), file);
    await screen.findByRole('button', { name: t('import.files.remove', { name: file.name }) });
    await click(user, t('import.next'));
    await click(user, t('import.preview.simulate'));
    await screen.findByText(t('import.report.nothingWritten'), {}, wait);
    flagged('m1010');
  });
});

describe('opening lot and date (F1)', () => {
  it('refuses a date that does not exist, with a message at the field', async () => {
    const { user, store } = await setup();
    const before = await stockMoves(store);
    const dialog = await lotDialog(user, '31/02/2027');
    expect(dialog.getByText(t('date.notExisting'))).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: t('import.todo.save') })).toBeDisabled();
    expect(await stockMoves(store)).toBe(before);
  });
});

describe('two taps on « à compléter »', () => {
  it('records the opening stock once, the dialog locked while it writes', async () => {
    const { user, store } = await setup();
    const before = await stockMoves(store);
    const dialog = await lotDialog(user, '31/12/2027');
    const held = holdWrites(store);
    twoTaps(dialog.getByRole('button', { name: t('import.todo.save') }));
    expect(dialog.getByLabelText(t('import.field.lotNumber'))).toBeDisabled();
    expect(dialog.getByRole('button', { name: t('common.cancel') })).toBeDisabled();
    expect(dialog.getByRole('button', { name: t('import.todo.save') })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await held.release();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await stockMoves(store)).toBe(before + 1);
  });

  it('keeps what was typed when the write fails', async () => {
    const { user, store } = await setup();
    const dialog = await lotDialog(user, '31/12/2027');
    const held = holdWrites(store);
    await user.click(dialog.getByRole('button', { name: t('import.todo.save') }));
    await held.fail();
    expect(dialog.getByLabelText(t('import.field.lotNumber'))).toHaveValue('L1');
    expect(dialog.getByLabelText(t('import.field.lotNumber'))).toBeEnabled();
    expect(dialog.getByText(t('error.unknown'))).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: t('common.cancel') })).toBeEnabled();
    expect(dialog.getByRole('button', { name: t('import.todo.save') })).toBeEnabled();
  });

  it('saves the allergens once', async () => {
    const { user, store } = await setup();
    await click(user, t('import.todo.allergens.open'));
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByLabelText(t('import.todo.allergens.none')));
    const before = (await store.all()).length;
    const held = holdWrites(store);
    twoTaps(dialog.getByRole('button', { name: t('import.todo.save') }));
    expect(dialog.getByRole('button', { name: t('common.cancel') })).toBeDisabled();
    await held.release();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await store.all()).length).toBe(before + 1);
    expect(await seedKilo(store).queries.productsWithoutAllergens()).toHaveLength(0);
  });
});
