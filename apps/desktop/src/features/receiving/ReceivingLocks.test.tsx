import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createKilo, MemoryEventStore } from '@kilo/db';
import { describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { holdWrites, twoTaps } from '../../test/held';
import {
  burst,
  CLOCK,
  gs1,
  GTIN_A,
  GTIN_A14,
  makeStore,
  renderApp,
  seedCatalogue,
  seedKilo,
} from '../../test/helpers';

/** K-RCV-019: a second tap while a write is pending never creates a duplicate. */

type User = ReturnType<typeof userEvent.setup>;
type Store = MemoryEventStore;

const NAME = 'Lentilles vertes 500 g';
const COMPLETE = gs1(GTIN_A14, '270818', 'LOT42');
const UNKNOWN = 'FOURN-ABC';

/** A scanner read, well after whatever was typed before. */
function scan(code: string) {
  const later = Date.now() + 1000;
  const spy = vi.spyOn(Date, 'now').mockReturnValue(later);
  try {
    burst(code);
  } finally {
    spy.mockRestore();
  }
}

async function setup(prepare?: (store: Store) => Promise<void>) {
  const store = makeStore();
  const catalogue = await seedCatalogue(seedKilo(store));
  await prepare?.(store);
  const user = userEvent.setup();
  renderApp(store, 'reception');
  return { store, user, catalogue };
}

async function openDelivery(user: User, supplier = 'Terres du Sud') {
  await user.selectOptions(await screen.findByLabelText(t('receiving.start.supplier')), supplier);
  await user.type(screen.getByLabelText(t('receiving.start.number')), 'BL-L');
  await user.click(button(t('receiving.start.open')));
  await screen.findByText(t('receiving.step.scan'));
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const count = async (store: Store, type: string) =>
  (await store.all()).filter((e) => e.type === type).length;
const state = (store: Store) => seedKilo(store).state();
const lines = async (store: Store) => {
  const s = await state(store);
  return [...s.deliveries.keys()].flatMap((id) => s.activeLines(id));
};

async function fillSheet(user: User) {
  const form = within(await screen.findByTestId('product-form'));
  await user.type(form.getByLabelText(t('receiving.product.name')), 'Miel 250 g');
  await user.type(form.getByLabelText(t('receiving.product.packSize.piece')), '6');
  await user.type(form.getByLabelText(t('receiving.product.price')), '18,60');
  await user.click(form.getByLabelText(t('receiving.product.allergens.none')));
  return form;
}

async function addRice(store: Store, supplierId: string) {
  const kilo = seedKilo(store);
  const product = await kilo.createProduct({
    name: 'Riz complet',
    category: 'Épicerie',
    kind: 'packaged',
    saleUnit: 'piece',
    vatBps: 550,
    allergens: [],
  });
  await kilo.createSupplierProduct({
    supplierId,
    productId: product.id,
    packSizeUnits: 6_000,
    purchasePriceHtMicros: 7_000_000,
  });
}

async function searchFor(user: User, text: string, name: RegExp) {
  const search = within(await screen.findByTestId('name-search'));
  await user.type(search.getByLabelText(t('receiving.search.field')), text);
  return search.findByRole('button', { name });
}

describe('two taps on a form of the receiving screen', () => {
  it('new product sheet from a scan: one product, one reference', async () => {
    const { store, user } = await setup();
    await openDelivery(user);
    scan(UNKNOWN);
    const form = await fillSheet(user);
    const held = holdWrites(store);
    twoTaps(form.getByRole('button', { name: t('receiving.product.submit') }));
    await held.release();
    await screen.findByTestId('line-editor');
    expect(await count(store, 'product.created')).toBe(2);
    expect(await count(store, 'supplier_product.created')).toBe(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('new product sheet without a code: one product', async () => {
    const { store, user } = await setup();
    await openDelivery(user);
    await user.click(button(t('receiving.search.open')));
    await user.click(button(t('receiving.search.createEmpty')));
    const form = await fillSheet(user);
    const held = holdWrites(store);
    twoTaps(form.getByRole('button', { name: t('receiving.product.submit') }));
    await held.release();
    await screen.findByTestId('line-editor');
    expect(await count(store, 'product.created')).toBe(2);
    expect(await count(store, 'supplier_product.created')).toBe(2);
  });

  it('link a code to a product: linked once', async () => {
    const { store, user } = await setup();
    await openDelivery(user);
    scan(UNKNOWN);
    await user.click(await screen.findByRole('button', { name: t('receiving.link.open') }));
    const hit = await searchFor(user, 'lentilles', /Lentilles vertes/);
    const held = holdWrites(store);
    twoTaps(hit);
    await held.release();
    await screen.findByTestId('line-editor');
    expect(await count(store, 'code_alias.created')).toBe(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('new supplier reference: one reference', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'Bio Plaine');
    scan(GTIN_A);
    const form = within(await screen.findByTestId('reference-form'));
    const held = holdWrites(store);
    twoTaps(form.getByRole('button', { name: t('receiving.other.confirm') }));
    await held.release();
    await screen.findByTestId('line-editor');
    expect(await count(store, 'supplier_product.created')).toBe(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('new supplier: one supplier', async () => {
    const { store, user } = await setup();
    await user.click(await screen.findByRole('button', { name: t('receiving.start.newSupplier') }));
    await user.type(screen.getByLabelText(t('receiving.start.supplierName')), 'Ferme du Lac');
    const held = holdWrites(store);
    twoTaps(button(t('receiving.start.createSupplier')));
    await held.release();
    expect(await count(store, 'supplier.created')).toBe(3);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('open a delivery: one delivery', async () => {
    const { store, user } = await setup();
    await user.selectOptions(
      await screen.findByLabelText(t('receiving.start.supplier')),
      'Terres du Sud',
    );
    await user.type(screen.getByLabelText(t('receiving.start.number')), 'BL-L');
    const held = holdWrites(store);
    twoTaps(button(t('receiving.start.open')));
    await held.release();
    await screen.findByText(t('receiving.step.scan'));
    expect(await count(store, 'delivery.opened')).toBe(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('validate: one lot', async () => {
    const { store, user } = await setup();
    await openDelivery(user);
    scan(COMPLETE);
    await screen.findByRole('article');
    const held = holdWrites(store);
    twoTaps(button(t('receiving.validate.button')));
    await held.release();
    await waitFor(async () => expect(await count(store, 'lot.created')).toBe(1));
    expect(await count(store, 'delivery.validated')).toBe(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('move a code to the right product: moved once', async () => {
    const { store, user, catalogue } = await setup();
    await addRice(store, catalogue.supplier.id);
    await openDelivery(user);
    scan(COMPLETE);
    await screen.findByRole('article');
    await user.click(button(`${t('receiving.lines.edit')} : ${NAME}`));
    await user.click(button(t('receiving.wrongProduct')));
    const hit = await searchFor(user, 'riz', /Riz complet/);
    const held = holdWrites(store);
    twoTaps(hit);
    await held.release();
    await screen.findByTestId('line-editor');
    expect(await count(store, 'code_alias.reassigned')).toBe(1);
    expect(await lines(store)).toHaveLength(1);
    expect(screen.getAllByTestId('line-editor')).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('undo: one pack given back', async () => {
    const { store, user } = await setup();
    await openDelivery(user);
    scan(COMPLETE);
    scan(COMPLETE);
    await waitFor(async () => expect((await lines(store))[0]?.packCount).toBe(2));
    const undo = await screen.findByRole('button', { name: t('receiving.added.undo') });
    const before = (await store.all()).length;
    const held = holdWrites(store);
    twoTaps(undo);
    await held.release();
    await waitFor(async () => expect((await lines(store))[0]?.packCount).toBe(1));
    expect((await store.all()).length).toBe(before + 1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('remove a scanned line: removed once', async () => {
    const { store, user } = await setup();
    await openDelivery(user);
    scan(COMPLETE);
    const card = within(await screen.findByRole('article'));
    const held = holdWrites(store);
    twoTaps(card.getByRole('button', { name: `${t('receiving.lines.remove')} : ${NAME}` }));
    await held.release();
    await waitFor(async () => expect(await lines(store)).toHaveLength(0));
    expect(await count(store, 'delivery.line_cancelled')).toBe(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('settle a code held twice from the list: settled once', async () => {
    const { store } = await setup(async (target) => {
      const s = await state(target);
      const supplier = [...s.suppliers.values()].find((x) => x.name === 'Terres du Sud')!;
      const other = new MemoryEventStore({ storeId: 's', deviceId: 'other' });
      await other.importRemote(await target.all());
      const link = async (into: Store, name: string) => {
        const kilo = createKilo({ store: into, clock: CLOCK, actor: name });
        const product = await kilo.createProduct({
          name,
          category: 'Épicerie',
          kind: 'packaged',
          saleUnit: 'piece',
          vatBps: 550,
          allergens: [],
        });
        const sp = await kilo.createSupplierProduct({
          supplierId: supplier.id,
          productId: product.id,
          packSizeUnits: 6_000,
          purchasePriceHtMicros: 7_000_000,
        });
        await kilo.addCodeAlias({ rawCode: 'DOUBLE-1', codeType: 'QR', supplierProductId: sp.id });
      };
      await link(target, 'Riz long');
      await link(other, 'Riz rond');
      await target.importRemote(await other.all());
    });
    const panel = within(await screen.findByTestId('duplicate-codes'));
    const assign = panel.getByRole('button', {
      name: new RegExp(t('receiving.duplicates.assign', { product: 'Riz rond' })),
    });
    const held = holdWrites(store);
    twoTaps(assign);
    await held.release();
    await waitFor(() => expect(screen.queryByTestId('duplicate-codes')).toBeNull());
    expect(await count(store, 'code_alias.reassigned')).toBe(1);
  });
});

const fault = () => screen.getByText(t('receiving.fault'));
const textbox = (scope: ReturnType<typeof within>, label: string) =>
  scope.getByLabelText(label) as HTMLInputElement;

describe('a form being written', () => {
  it('disables the whole product sheet and the search buttons', async () => {
    const { store, user } = await setup();
    await openDelivery(user);
    scan(UNKNOWN);
    const form = await fillSheet(user);
    const held = holdWrites(store);
    await user.click(form.getByRole('button', { name: t('receiving.product.submit') }));
    for (const control of [
      form.getByRole('button', { name: t('receiving.product.kind.produce') }),
      form.getByRole('button', { name: t('receiving.product.unit.kg') }),
      ...form.getAllByRole('textbox'),
      ...form.getAllByRole('checkbox'),
      form.getByRole('combobox'),
      form.getByRole('button', { name: t('receiving.product.submit') }),
      form.getByRole('button', { name: t('common.cancel') }),
      button(t('receiving.link.open')),
      button(t('receiving.search.open')),
      button(t('receiving.validate.button')),
    ])
      expect(control).toBeDisabled();
    await held.release();
    await screen.findByTestId('line-editor');
    expect(button(t('receiving.validate.button'))).toBeEnabled();
  });

  it('keeps what was typed and shows the error when the write fails', async () => {
    const { store, user } = await setup();
    await openDelivery(user);
    scan(UNKNOWN);
    const form = await fillSheet(user);
    const held = holdWrites(store);
    await user.click(form.getByRole('button', { name: t('receiving.product.submit') }));
    // A code read meanwhile waits, and does not wipe the error.
    scan(GTIN_A);
    await held.fail();
    await screen.findByTestId('held-codes');
    expect(fault()).toBeInTheDocument();
    expect(textbox(form, t('receiving.product.name'))).toHaveValue('Miel 250 g');
    expect(textbox(form, t('receiving.product.name'))).toBeEnabled();
    expect(await count(store, 'product.created')).toBe(1);
    await user.click(form.getByRole('button', { name: t('receiving.product.submit') }));
    await screen.findByTestId('line-editor');
    expect(await count(store, 'product.created')).toBe(2);
    expect(screen.queryByText(t('receiving.fault'))).toBeNull();
  });

  it('disables the reference form, and keeps its values when the write fails', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'Bio Plaine');
    scan(GTIN_A);
    const form = within(await screen.findByTestId('reference-form'));
    const price = textbox(form, t('receiving.product.price'));
    await user.clear(price);
    await user.type(price, '9,90');
    const held = holdWrites(store);
    await user.click(form.getByRole('button', { name: t('receiving.other.confirm') }));
    expect(price).toBeDisabled();
    expect(form.getByRole('button', { name: t('common.cancel') })).toBeDisabled();
    await held.fail();
    expect(fault()).toBeInTheDocument();
    expect(price).toHaveValue('9,90');
    expect(price).toBeEnabled();
  });

  it('disables the name search while the choice is written', async () => {
    const { store, user } = await setup();
    await openDelivery(user);
    scan(UNKNOWN);
    await user.click(await screen.findByRole('button', { name: t('receiving.link.open') }));
    const hit = await searchFor(user, 'lentilles', /Lentilles vertes/);
    const held = holdWrites(store);
    await user.click(hit);
    expect(hit).toBeDisabled();
    expect(button(t('receiving.search.close'))).toBeDisabled();
    await held.release();
    await screen.findByTestId('line-editor');
  });

  it('gives a scan read meanwhile its turn once the sheet is written', async () => {
    const { store, user } = await setup();
    await openDelivery(user);
    scan(UNKNOWN);
    const form = await fillSheet(user);
    const held = holdWrites(store);
    await user.click(form.getByRole('button', { name: t('receiving.product.submit') }));
    scan(GTIN_A);
    await held.release();
    // The new line is open: the other parcel waits for it, named.
    await screen.findByTestId('line-editor');
    expect(await screen.findByTestId('held-codes')).toHaveTextContent(GTIN_A);
  });

  it.each([
    ['supplier', 'receiving.start.createSupplier'],
    ['delivery', 'receiving.start.open'],
  ])('disables the delivery form and keeps its values when the %s fails', async (_, action) => {
    const { store, user } = await setup();
    await user.click(await screen.findByRole('button', { name: t('receiving.start.newSupplier') }));
    const name = screen.getByLabelText(t('receiving.start.supplierName'));
    const number = screen.getByLabelText(t('receiving.start.number'));
    await user.selectOptions(screen.getByLabelText(t('receiving.start.supplier')), 'Terres du Sud');
    await user.type(name, 'Ferme du Lac');
    await user.type(number, 'BL-7');
    const held = holdWrites(store);
    await user.click(button(t(action)));
    expect(name).toBeDisabled();
    expect(number).toBeDisabled();
    expect(button(t('receiving.start.open'))).toBeDisabled();
    expect(button(t('receiving.start.createSupplier'))).toBeDisabled();
    await held.fail();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(name).toHaveValue('Ferme du Lac');
    expect(number).toHaveValue('BL-7');
    expect(number).toBeEnabled();
  });

  it('keeps a code read during a validation for the next delivery', async () => {
    const { store, user } = await setup();
    await openDelivery(user);
    scan(COMPLETE);
    await screen.findByRole('article');
    const held = holdWrites(store);
    await user.click(button(t('receiving.validate.button')));
    scan(UNKNOWN);
    await held.release();
    expect(await screen.findByTestId('held-codes')).toHaveTextContent(UNKNOWN);
    expect(screen.queryByText(t('receiving.step.scan'))).toBeNull();
    expect(await count(store, 'delivery.validated')).toBe(1);
  });
});

describe('the removal dialog while it writes', () => {
  async function askRemoval() {
    const { store, user } = await setup();
    await openDelivery(user);
    scan(GTIN_A);
    const line = within(await screen.findByTestId('line-editor'));
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'M1');
    await user.type(line.getByLabelText(t('receiving.line.dlc')), '01/06/2027');
    await user.click(button(t('receiving.line.confirm')));
    await waitFor(() => expect(screen.queryByTestId('line-editor')).toBeNull());
    const removeLine = { name: `${t('receiving.lines.remove')} : ${NAME}` };
    await user.click(screen.getAllByRole('button', removeLine)[0]!);
    const dialog = within(screen.getByRole('dialog'));
    const control = (name: string) => dialog.getByRole('button', { name });
    return { store, user, control };
  }

  it('stays, with no way out, until the line is removed once', async () => {
    const { store, user, control } = await askRemoval();
    const held = holdWrites(store);
    twoTaps(control(t('receiving.lines.removeConfirm')));
    expect(control(t('receiving.lines.removeConfirm'))).toBeDisabled();
    expect(control(t('common.cancel'))).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await held.release();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await count(store, 'delivery.line_cancelled')).toBe(1);
  });

  it('is released and says why when the removal fails', async () => {
    const { store, user, control } = await askRemoval();
    const held = holdWrites(store);
    await user.click(control(t('receiving.lines.removeConfirm')));
    await held.fail();
    expect(control(t('receiving.lines.removeConfirm'))).toBeEnabled();
    expect(control(t('common.cancel'))).toBeEnabled();
    expect(within(screen.getByRole('dialog')).getByText(t('error.unknown'))).toBeInTheDocument();
    expect(await lines(store)).toHaveLength(1);
  });
});
