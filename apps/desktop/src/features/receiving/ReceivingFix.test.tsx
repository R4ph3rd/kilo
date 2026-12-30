import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createKilo, MemoryEventStore, PUSHED_SEQ_KEY } from '@kilo/db';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { fakeCamera, removeCamera, view } from '../../test/camera';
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

vi.mock('../../lib/cameraFrame', () => ({ grabFrame: () => ({}) }));
vi.mock('../../lib/barcodeDecoder', () => ({ decodeImage: async () => view.code }));

afterEach(() => {
  removeCamera();
  localStorage.clear();
  Reflect.deleteProperty(navigator, 'storage');
});

type User = ReturnType<typeof userEvent.setup>;
type Store = MemoryEventStore;

const COMPLETE = gs1(GTIN_A14, '270818', 'LOT42');
const NAME = 'Lentilles vertes 500 g';
const REMOVE = `${t('receiving.lines.remove')} : ${NAME}`;

async function openDelivery(user: User, number: string) {
  await user.selectOptions(
    await screen.findByLabelText(t('receiving.start.supplier')),
    'Terres du Sud',
  );
  await user.type(screen.getByLabelText(t('receiving.start.number')), number);
  await user.click(screen.getByRole('button', { name: t('receiving.start.open') }));
  await screen.findByText(t('receiving.step.scan'));
}

async function setup(route = 'reception') {
  const store = makeStore();
  const catalogue = await seedCatalogue(seedKilo(store));
  const user = userEvent.setup();
  renderApp(store, route);
  return { store, user, catalogue, kilo: seedKilo(store) };
}

const lines = async (store: Store) => {
  const s = await seedKilo(store).state();
  return [...s.deliveries.keys()].flatMap((id) => s.activeLines(id));
};
const editor = async () => within(await screen.findByTestId('line-editor'));
const table = () => within(screen.getByRole('table'));
const card = () => within(screen.getByRole('article'));
const confirmButton = () => screen.getByRole('button', { name: t('receiving.line.confirm') });

describe('undo of the last automatic add', () => {
  it('takes a new line back from the workspace', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'BL-1');
    burst(COMPLETE);
    await waitFor(async () => expect(await lines(store)).toHaveLength(1));
    await user.click(await screen.findByRole('button', { name: t('receiving.added.undo') }));
    await waitFor(async () => expect(await lines(store)).toHaveLength(0));
    expect(screen.queryByRole('button', { name: t('receiving.added.undo') })).toBeNull();
  });

  it('takes a new line back from the camera overlay', async () => {
    fakeCamera();
    const { store, user } = await setup();
    await openDelivery(user, 'BL-2');
    await user.click(screen.getByRole('button', { name: t('receiving.camera.open') }));
    const overlay = within(await screen.findByTestId('receiving-camera'));
    view.code = COMPLETE;
    await user.click(await overlay.findByRole('button', { name: t('receiving.added.undo') }));
    await waitFor(async () => expect(await lines(store)).toHaveLength(0));
  });
});

describe('removing a line', () => {
  it('removes a scanned line at once, from the card and from the table', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'BL-3');
    burst(COMPLETE);
    await screen.findByRole('article');
    await user.click(card().getByRole('button', { name: REMOVE }));
    await waitFor(async () => expect(await lines(store)).toHaveLength(0));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(t('receiving.lines.removed'))).toBeInTheDocument();

    burst(COMPLETE);
    await screen.findByRole('table');
    await user.click(table().getByRole('button', { name: REMOVE }));
    await waitFor(async () => expect(await lines(store)).toHaveLength(0));
  });

  it('asks before removing a line typed by hand', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'BL-4');
    burst(GTIN_A);
    const line = await editor();
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'M1');
    await user.type(line.getByLabelText(t('receiving.line.dlc')), '01/06/2027');
    await user.click(confirmButton());
    // The editor is an article too: the card is there once the line is written and it has closed.
    await waitFor(() => expect(screen.queryByTestId('line-editor')).toBeNull());

    await user.click(card().getByRole('button', { name: REMOVE }));
    let dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: t('common.cancel') }));
    expect(await lines(store)).toHaveLength(1);

    await user.click(card().getByRole('button', { name: REMOVE }));
    dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: t('receiving.lines.removeConfirm') }));
    await waitFor(async () => expect(await lines(store)).toHaveLength(0));
  });

  async function scannedThenPhoneValidates(number: string) {
    const all = await setup();
    const { store, user, kilo } = all;
    await openDelivery(user, number);
    burst(COMPLETE);
    await screen.findByRole('article');
    const other = new MemoryEventStore({ storeId: 's', deviceId: 'other' });
    await other.importRemote(await store.all());
    const [deliveryId] = [...(await kilo.state()).deliveries.keys()];
    const validate = async () => {
      const away = createKilo({ store: other, clock: CLOCK, actor: 'other' });
      expect((await away.validateDelivery(deliveryId!)).ok).toBe(true);
      return other.all();
    };
    return { ...all, validate };
  }

  it('lists the case once when another device had validated the line removed here', async () => {
    const { store, user, validate } = await scannedThenPhoneValidates('BL-5');
    await user.click(card().getByRole('button', { name: REMOVE }));
    await waitFor(async () => expect(await lines(store)).toHaveLength(0));
    const events = await validate();
    await act(async () => void (await store.importRemote(events)));

    expect((await screen.findAllByText(t('issues.mark'))).length).toBeGreaterThan(0);
    await user.click(screen.getAllByRole('button', { name: t('receiving.list.detail') })[0]!);
    const dialog = within(screen.getByRole('dialog'));
    expect(await dialog.findAllByText(t('issues.line_removed_but_stocked.title'))).toHaveLength(1);
    expect(dialog.getAllByTestId('issue-case')).toHaveLength(1);
  });

  it('says that a removal refused by a validation was not recorded', async () => {
    const { store, validate } = await scannedThenPhoneValidates('BL-5B');
    const events = await validate();
    const remove = card().getByRole('button', { name: REMOVE });
    // The validation is in the log but the screen has not redrawn when the tap comes.
    await act(async () => {
      await store.importRemote(events);
      fireEvent.click(remove);
    });
    const title = t('receiving.validatedElsewhere.title', { number: 'BL-5B' });
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect((await store.all()).filter((e) => e.type === 'delivery.line_cancelled')).toHaveLength(0);
  });
});

describe('quantity and origin', () => {
  it('blocks a line without quantity, then stores quantity times packs', async () => {
    const { store, user, kilo, catalogue } = await setup();
    await kilo.createSupplierProduct({
      supplierId: catalogue.supplier.id,
      productId: catalogue.packaged.id,
      gtin: '4006381333931',
      purchasePriceHtMicros: 5_000_000,
    });
    await openDelivery(user, 'BL-6');
    burst('4006381333931');
    const line = await editor();
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'M1');
    await user.type(line.getByLabelText(t('receiving.line.dlc')), '01/06/2027');
    await user.click(confirmButton());
    expect(line.getByText(t('receiving.line.quantityRequired'))).toBeInTheDocument();
    expect(await lines(store)).toHaveLength(0);
    await user.type(line.getByLabelText(t('receiving.line.quantityPieces')), '8');
    await user.click(confirmButton());
    await waitFor(async () => expect((await lines(store))[0]?.netUnits).toBe(8000));
  });

  it('asks for the origin of produce before confirming', async () => {
    const { store, user, kilo, catalogue } = await setup();
    const apple = await kilo.createProduct({
      name: 'Pommes',
      category: 'Fruits',
      kind: 'produce',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    await kilo.createSupplierProduct({
      supplierId: catalogue.supplier.id,
      productId: apple.id,
      gtin: '4006381333931',
      packSizeGrams: 10_000,
      purchasePriceHtMicros: 15_000_000,
    });
    await openDelivery(user, 'BL-7');
    burst('4006381333931');
    const line = await editor();
    await user.click(confirmButton());
    expect(line.getByText(t('receiving.line.originRequired'))).toBeInTheDocument();
    expect(await lines(store)).toHaveLength(0);
    await user.type(line.getByLabelText(t('receiving.line.origin')), 'France');
    await user.click(confirmButton());
    await waitFor(async () => expect((await lines(store))[0]?.origin).toBe('France'));
  });
});

describe('the wrong product', () => {
  async function addRice(kilo: ReturnType<typeof seedKilo>, supplierId: string) {
    const product = await kilo.createProduct({
      name: 'Riz complet',
      category: 'Épicerie',
      kind: 'packaged',
      saleUnit: 'piece',
      vatBps: 550,
      allergens: [],
    });
    const sp = await kilo.createSupplierProduct({
      supplierId,
      productId: product.id,
      packSizeUnits: 6_000,
      purchasePriceHtMicros: 7_000_000,
    });
    return { product, sp };
  }

  const pickRice = async (user: User) => {
    await user.click(screen.getByRole('button', { name: t('receiving.wrongProduct') }));
    const search = within(await screen.findByTestId('name-search'));
    await user.type(search.getByLabelText(t('receiving.search.field')), 'riz');
    await user.click(await search.findByRole('button', { name: /Riz complet/ }));
  };

  it('moves the code and the open line to the right product', async () => {
    const { store, user, kilo, catalogue } = await setup();
    const rice = await addRice(kilo, catalogue.supplier.id);
    await openDelivery(user, 'BL-8');
    burst(COMPLETE);
    await screen.findByRole('article');
    await user.click(
      card().getByRole('button', { name: `${t('receiving.lines.edit')} : ${NAME}` }),
    );
    await pickRice(user);
    await waitFor(async () =>
      expect(await lines(store)).toMatchObject([
        { supplierProductId: rice.sp.id, lotNumber: 'LOT42', priceMicros: 7_000_000 },
      ]),
    );
    expect((await editor()).getByText('Riz complet')).toBeInTheDocument();
    // The next scan of the code is the right product.
    const [deliveryId] = [...(await kilo.state()).deliveries.keys()];
    expect((await kilo.scan(deliveryId!, GTIN_A)).proposal?.productId).toBe(rice.product.id);
  });

  it('corrects a known code before the line exists', async () => {
    const { user, kilo, catalogue } = await setup();
    const rice = await addRice(kilo, catalogue.supplier.id);
    await openDelivery(user, 'BL-9');
    burst(GTIN_A);
    await editor();
    await pickRice(user);
    await waitFor(async () =>
      expect((await editor()).getByText('Riz complet')).toBeInTheDocument(),
    );
    const [deliveryId] = [...(await kilo.state()).deliveries.keys()];
    expect((await kilo.scan(deliveryId!, GTIN_A)).proposal?.supplierProductId).toBe(rice.sp.id);
  });
});

describe('codes held twice (manager)', () => {
  it('lists a code two devices gave to two products and settles it', async () => {
    const store = makeStore();
    const catalogue = await seedCatalogue(seedKilo(store));
    const other = new MemoryEventStore({ storeId: 's', deviceId: 'other' });
    await other.importRemote(await store.all());
    const link = async (target: Store, name: string) => {
      const kilo = createKilo({ store: target, clock: CLOCK, actor: name });
      const product = await kilo.createProduct({
        name,
        category: 'Épicerie',
        kind: 'packaged',
        saleUnit: 'piece',
        vatBps: 550,
        allergens: [],
      });
      const sp = await kilo.createSupplierProduct({
        supplierId: catalogue.supplier.id,
        productId: product.id,
        packSizeUnits: 6_000,
        purchasePriceHtMicros: 7_000_000,
      });
      await kilo.addCodeAlias({ rawCode: 'DOUBLE-1', codeType: 'QR', supplierProductId: sp.id });
    };
    await link(store, 'Riz long');
    await link(other, 'Riz rond');
    await store.importRemote(await other.all());

    const user = userEvent.setup();
    renderApp(store, 'reception');
    const panel = within(await screen.findByTestId('duplicate-codes'));
    await user.click(
      panel.getByRole('button', {
        name: new RegExp(t('receiving.duplicates.assign', { product: 'Riz rond' })),
      }),
    );
    await waitFor(() => expect(screen.queryByTestId('duplicate-codes')).toBeNull());
    expect(await seedKilo(store).queries.duplicateCodes()).toHaveLength(0);
  });
});

describe('phone', () => {
  const GRANT = { storeId: 's', deviceId: 'd', token: 't', role: 'mobile' };

  function renderPhone(store: Store) {
    localStorage.setItem('kilo.sync', JSON.stringify({ url: 'https://sync.test', ...GRANT }));
    window.location.hash = '#/reception';
    const fetch = () => Promise.reject(new Error('down'));
    render(<App store={store} fetch={fetch} clock={CLOCK} requireIdentityChoice />);
  }

  it('hides « Nouveau produit », keeps the data and counts receipts to sync', async () => {
    const persist = vi.fn(async () => false);
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { persist } });
    const store = makeStore();
    const kilo = seedKilo(store);
    const { supplier, sp } = await seedCatalogue(kilo);
    const d = await kilo.openDelivery({ supplierId: supplier.id, number: 'BL-P', date: CLOCK() });
    await kilo.addLine(d.id, {
      supplierProductId: sp.id,
      packCount: 1,
      priceMicros: 1_000_000,
      lotNumber: 'L1',
      expiry: '2027-01-01',
      expiryKind: 'DLC',
    });
    await kilo.validateDelivery(d.id);
    renderPhone(store);
    expect(await screen.findByText(t('receiving.unsynced', { count: 1 }))).toBeInTheDocument();
    expect(screen.queryByTestId('rcv-new-product')).toBeNull();
    expect(persist).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: t('auth.logout') }));
    const dialog = screen.getByRole('dialog', { name: t('auth.unpair.title') });
    expect(dialog).toHaveTextContent(t('auth.unpair.pendingBody'));
  });

  it('shows no count once everything was sent', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    await store.saveMeta(PUSHED_SEQ_KEY, String((await store.head()).seq));
    renderPhone(store);
    await screen.findByRole('button', { name: t('receiving.start.open') });
    expect(screen.queryByText(t('receiving.unsynced', { count: 0 }))).toBeNull();
  });
});

describe('a date that does not exist in the line editor (review F1)', () => {
  it('says so at the field and writes no line', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'BL-F1');
    burst(GTIN_A);
    const line = await editor();
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'L1');
    await user.type(line.getByLabelText(t('receiving.line.dlc')), '31/02/2027');
    await user.click(line.getByRole('button', { name: t('receiving.line.confirm') }));
    expect(line.getByText(t('date.notExisting'))).toBeInTheDocument();
    expect((await store.all()).filter((e) => e.type.includes('line'))).toHaveLength(0);
  });
});

describe('codes waiting when the delivery is validated elsewhere (review F10)', () => {
  it('keeps them and offers them for the next delivery', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'BL-F10');
    burst(COMPLETE);
    await screen.findByRole('article');
    // A line open and not confirmed: the next code waits.
    burst(GTIN_A);
    await editor();
    burst('FOURN-ABC');
    expect(await screen.findByTestId('held-codes')).toHaveTextContent('FOURN-ABC');

    const other = new MemoryEventStore({ storeId: 's', deviceId: 'other' });
    await other.importRemote(await store.all());
    const [deliveryId] = [...(await seedKilo(store).state()).deliveries.keys()];
    const otherKilo = createKilo({ store: other, clock: CLOCK, actor: 'other' });
    expect((await otherKilo.validateDelivery(deliveryId!)).ok).toBe(true);
    await act(async () => void (await store.importRemote(await other.all())));

    // The delivery closed under our feet: the code is still named.
    await screen.findByRole('button', { name: t('receiving.start.open') });
    expect(screen.getByTestId('held-codes')).toHaveTextContent('FOURN-ABC');
    await openDelivery(user, 'BL-F10B');
    await user.click(await screen.findByRole('button', { name: t('receiving.held.continue') }));
    expect(await screen.findByTestId('product-form')).toBeInTheDocument();
  });
});
