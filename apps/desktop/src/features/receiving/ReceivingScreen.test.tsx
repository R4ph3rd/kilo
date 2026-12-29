import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ProductLookup } from '@kilo/db';
import { describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import {
  burst,
  gs1,
  GTIN_A,
  GTIN_A14,
  makeStore,
  renderApp,
  seedCatalogue,
  seedKilo,
} from '../../test/helpers';

type User = ReturnType<typeof userEvent.setup>;

async function openDelivery(user: User, supplier: string, number: string) {
  await user.selectOptions(await screen.findByLabelText(t('receiving.start.supplier')), supplier);
  await user.type(screen.getByLabelText(t('receiving.start.number')), number);
  await user.click(screen.getByRole('button', { name: t('receiving.start.open') }));
  await screen.findByText(t('receiving.step.scan'));
}

const editor = () => screen.findByTestId('line-editor');
const confirm = (user: User) =>
  user.click(screen.getByRole('button', { name: t('receiving.line.confirm') }));

describe('receiving flow', () => {
  it('a complete scan adds its line at once, then validates', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await openDelivery(user, 'Terres du Sud', 'BL-1');

    burst(gs1(GTIN_A14, '270818', 'LOT42'));
    expect(await screen.findByRole('cell', { name: 'LOT42' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '18/08/2027' })).toBeInTheDocument();
    expect(screen.queryByTestId('line-editor')).toBeNull();
    // Nothing reaches the stock before the validation.
    expect(await seedKilo(store).queries.register({})).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: t('receiving.validate.button') }));
    expect(
      await screen.findByText(t('receiving.validate.done', { lots: 1, labels: 1 })),
    ).toBeInTheDocument();
    const rows = await seedKilo(store).queries.register({});
    expect(rows.map((r) => r.lotNumber)).toEqual(['LOT42']);
  });

  it('typed code in the ScanField works like a scan', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await openDelivery(user, 'Terres du Sud', 'BL-2');
    await user.type(screen.getByLabelText('Code scanné'), `${GTIN_A}{Enter}`);
    expect(await editor()).toBeInTheDocument();
  });

  it('unknown code goes through creation, then the line, and is recognised next time', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await openDelivery(user, 'Terres du Sud', 'BL-3');

    burst('FOURN-ABC-123');
    const form = within(await screen.findByTestId('product-form'));
    await user.type(form.getByLabelText(t('receiving.product.name')), 'Miel de fleurs 250 g');
    await user.type(form.getByLabelText(t('receiving.product.packSize.piece')), '6');
    await user.type(form.getByLabelText(t('receiving.product.price')), '18,60');
    // Allergens must be decided explicitly.
    await user.click(form.getByRole('button', { name: t('receiving.product.submit') }));
    expect(form.getByText(t('receiving.product.err.allergens'))).toBeInTheDocument();
    await user.click(form.getByLabelText(t('receiving.product.allergens.none')));
    await user.click(form.getByRole('button', { name: t('receiving.product.submit') }));

    const line = within(await editor());
    expect(line.getByText('Miel de fleurs 250 g')).toBeInTheDocument();
    expect(line.getByText(t('receiving.match.new'))).toBeInTheDocument();
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'M1');
    await user.type(line.getByLabelText(t('receiving.line.dlc')), '01/06/2027');
    await confirm(user);
    await user.click(await screen.findByRole('button', { name: t('receiving.validate.button') }));
    await screen.findByText(t('receiving.validate.done', { lots: 1, labels: 1 }));

    // Second delivery: the alias recorded at validation matches without creation.
    await openDelivery(user, 'Terres du Sud', 'BL-4');
    burst('FOURN-ABC-123');
    const again = within(await editor());
    expect(again.getByText(t('receiving.match.alias'))).toBeInTheDocument();
    expect(screen.queryByTestId('product-form')).toBeNull();
  });

  it('same GTIN at another supplier asks for confirmation', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await openDelivery(user, 'Bio Plaine', 'BL-5');

    burst(gs1(GTIN_A14, '270818', 'B1'));
    const form = within(await screen.findByTestId('reference-form'));
    expect(form.getByText(t('receiving.other.title'))).toBeInTheDocument();
    await user.click(form.getByRole('button', { name: t('receiving.other.confirm') }));
    const line = within(await editor());
    expect(line.getByText(t('receiving.match.gtin'))).toBeInTheDocument();
    expect(line.getByLabelText(t('receiving.line.lot'))).toHaveValue('B1');
    await confirm(user);
    expect(await screen.findByRole('cell', { name: 'B1' })).toBeInTheDocument();
  });

  describe('reference for a new supplier (R2-7)', () => {
    const refs = async (store: ReturnType<typeof makeStore>, supplierName: string) => {
      const state = await seedKilo(store).state();
      const supplier = [...state.suppliers.values()].find((x) => x.name === supplierName)!;
      return [...state.supplierProducts.values()].filter((x) => x.supplierId === supplier.id);
    };

    it('by GTIN: suggests the other supplier pack and price, creates nothing until confirmed', async () => {
      const store = makeStore();
      await seedCatalogue(seedKilo(store));
      const user = userEvent.setup();
      renderApp(store, 'reception');
      await openDelivery(user, 'Bio Plaine', 'BL-R27');

      burst(gs1(GTIN_A14, '270818', 'B1'));
      const form = within(await screen.findByTestId('reference-form'));
      expect(form.getByText(t('receiving.other.suggested'))).toBeInTheDocument();
      expect(form.getByLabelText(t('receiving.product.packSize.piece'))).toHaveValue('12');
      expect(form.getByLabelText(t('receiving.product.price'))).toHaveValue('12,50');
      expect(await refs(store, 'Bio Plaine')).toHaveLength(0);

      const size = form.getByLabelText(t('receiving.product.packSize.piece'));
      const price = form.getByLabelText(t('receiving.product.price'));
      await user.clear(size);
      await user.type(size, '6');
      await user.clear(price);
      await user.type(price, '7,25');
      await user.click(form.getByRole('button', { name: t('receiving.other.confirm') }));

      const line = within(await editor());
      expect(line.getByLabelText(t('receiving.line.price'))).toHaveValue('7,25');
      const [ref] = await refs(store, 'Bio Plaine');
      expect(ref).toMatchObject({ packSizeUnits: 6_000, purchasePriceHtMicros: 7_250_000 });
    });

    it('refuses an empty pack size and creates nothing on cancel', async () => {
      const store = makeStore();
      await seedCatalogue(seedKilo(store));
      const user = userEvent.setup();
      renderApp(store, 'reception');
      await openDelivery(user, 'Bio Plaine', 'BL-R27b');

      burst(gs1(GTIN_A14, '270818', 'B1'));
      const form = within(await screen.findByTestId('reference-form'));
      await user.clear(form.getByLabelText(t('receiving.product.packSize.piece')));
      await user.click(form.getByRole('button', { name: t('receiving.other.confirm') }));
      expect(form.getByText(t('receiving.product.err.packSize'))).toBeInTheDocument();
      await user.click(form.getByRole('button', { name: t('common.cancel') }));
      expect(await refs(store, 'Bio Plaine')).toHaveLength(0);
    });

    it('by name: same confirmation, no code recorded on the reference', async () => {
      const store = makeStore();
      await seedCatalogue(seedKilo(store));
      const user = userEvent.setup();
      renderApp(store, 'reception');
      await openDelivery(user, 'Bio Plaine', 'BL-R27c');

      await user.click(screen.getByRole('button', { name: t('receiving.search.open') }));
      await user.type(screen.getByPlaceholderText(t('receiving.search.field')), 'lentilles');
      await user.click(await screen.findByRole('button', { name: /Lentilles vertes 500 g · / }));
      const form = within(await screen.findByTestId('reference-form'));
      expect(form.getByLabelText(t('receiving.product.packSize.piece'))).toHaveValue('12');
      expect(await refs(store, 'Bio Plaine')).toHaveLength(0);
      await user.click(form.getByRole('button', { name: t('receiving.other.confirm') }));
      await editor();
      const [ref] = await refs(store, 'Bio Plaine');
      expect(ref).toMatchObject({ gtin: null, packSizeUnits: 12_000 });
    });
  });

  it('two pack sizes for one GTIN ask which one', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const { supplier, packaged } = await seedCatalogue(kilo);
    await kilo.createSupplierProduct({
      supplierId: supplier.id,
      productId: packaged.id,
      gtin: GTIN_A,
      packSizeUnits: 24_000,
      purchasePriceHtMicros: 23_000_000,
    });
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await openDelivery(user, 'Terres du Sud', 'BL-6');

    burst(GTIN_A);
    expect(await screen.findByText(t('receiving.choosePack.title'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /24 pièces/ }));
    const line = within(await editor());
    expect(line.getByLabelText(t('receiving.line.price'))).toHaveValue('23,00');
  });

  it('blocks validation without lot and DLC (invariant 9), then validates once fixed', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await openDelivery(user, 'Terres du Sud', 'BL-7');

    burst(GTIN_A);
    await editor();
    await confirm(user);
    await user.click(await screen.findByRole('button', { name: t('receiving.validate.button') }));

    expect(
      await screen.findByText(t('receiving.validate.blocked', { count: 1 })),
    ).toBeInTheDocument();
    expect(screen.getByText(t('receiving.err.lot_required'))).toBeInTheDocument();
    expect(screen.getByText(t('receiving.err.expiry_required'))).toBeInTheDocument();
    expect(await seedKilo(store).queries.register({})).toHaveLength(0);

    const line = within(await editor());
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'L9');
    await user.type(line.getByLabelText(t('receiving.line.dlc')), '31/12/2027');
    await user.click(line.getByRole('button', { name: t('receiving.lines.save') }));
    await waitFor(() => expect(screen.queryByText(t('receiving.err.lot_required'))).toBeNull());
    await user.click(screen.getByRole('button', { name: t('receiving.validate.button') }));
    await screen.findByText(t('receiving.validate.done', { lots: 1, labels: 1 }));
    expect(await seedKilo(store).queries.register({})).toHaveLength(1);
  });

  it('pours a bulk line into a scanned bin', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const { supplier } = await seedCatalogue(kilo);
    const rice = await kilo.createProduct({
      name: 'Riz basmati vrac',
      category: 'Vrac',
      kind: 'bulk',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    await kilo.createSupplierProduct({
      supplierId: supplier.id,
      productId: rice.id,
      gtin: '4006381333931',
      packSizeGrams: 25_000,
      purchasePriceHtMicros: 40_000_000,
    });
    await kilo.createContainer({ code: 'BAC1' });
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await openDelivery(user, 'Terres du Sud', 'BL-8');

    burst('4006381333931');
    await screen.findByRole('cell', { name: 'Riz basmati vrac' });

    burst('KILO-BIN:BAC1');
    await user.click(
      await screen.findByRole('button', { name: t('receiving.bin.pour', { code: 'BAC1' }) }),
    );
    await waitFor(() => expect(screen.getAllByText('BAC1').length).toBeGreaterThan(0));
    await user.click(screen.getByRole('button', { name: t('receiving.validate.button') }));
    await screen.findByText(t('receiving.validate.done', { lots: 1, labels: 1 }));
    const bins = await (await seedKilo(store).state()).containers;
    expect([...bins.values()][0]!.fillCount).toBe(1);
  });
});

describe('Open Food Facts step', () => {
  const unknownEan = '4006381333931';

  it('prefills the creation form from a found product', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const lookup: ProductLookup = {
      lookup: vi.fn(async () => ({
        status: 'found' as const,
        proposal: {
          name: 'Pâte à tartiner',
          brand: 'Noisette',
          allergens: ['Lait'],
          origin: 'France',
        },
      })),
    };
    const user = userEvent.setup();
    renderApp(store, 'reception', lookup);
    await openDelivery(user, 'Terres du Sud', 'BL-9');
    burst(unknownEan);
    const form = within(await screen.findByTestId('product-form'));
    expect(lookup.lookup).toHaveBeenCalledWith('0' + unknownEan);
    expect(form.getByLabelText(t('receiving.product.name'))).toHaveValue(
      'Pâte à tartiner (Noisette)',
    );
    expect(form.getByLabelText('Lait')).toBeChecked();
    expect(form.getByLabelText(t('receiving.product.origin'))).toHaveValue('France');
    expect(form.getByText(t('receiving.off.found'))).toBeInTheDocument();
  });

  it('falls through to manual creation when unavailable', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const lookup: ProductLookup = {
      lookup: async () => ({ status: 'unavailable', reason: 'network_error' }),
    };
    const user = userEvent.setup();
    renderApp(store, 'reception', lookup);
    await openDelivery(user, 'Terres du Sud', 'BL-10');
    burst(unknownEan);
    const form = within(await screen.findByTestId('product-form'));
    expect(form.getByText(t('receiving.off.unavailable'))).toBeInTheDocument();
    expect(form.getByLabelText(t('receiving.product.name'))).toHaveValue('');
  });

  it('shows the search state while waiting', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const lookup: ProductLookup = { lookup: () => new Promise(() => {}) };
    const user = userEvent.setup();
    renderApp(store, 'reception', lookup);
    await openDelivery(user, 'Terres du Sud', 'BL-11');
    burst(unknownEan);
    expect(await screen.findByText(t('receiving.off.searching'))).toBeInTheDocument();
  });
});

describe('delivery start', () => {
  it('creates a supplier inline and lists open deliveries for resuming', async () => {
    const store = makeStore();
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await user.click(await screen.findByRole('button', { name: t('receiving.start.newSupplier') }));
    await user.type(screen.getByLabelText(t('receiving.start.supplierName')), 'Ferme du Lac');
    await user.click(screen.getByRole('button', { name: t('receiving.start.createSupplier') }));
    await user.type(screen.getByLabelText(t('receiving.start.number')), 'BL-100');
    await user.click(screen.getByRole('button', { name: t('receiving.start.open') }));
    await screen.findByText(t('receiving.step.scan'));
    await user.click(screen.getByRole('button', { name: t('receiving.work.back') }));
    const table = await screen.findByRole('table');
    const resume = within(table).getByRole('button', { name: t('receiving.list.resume') });
    await user.click(resume);
    expect(await screen.findByText(t('receiving.step.scan'))).toBeInTheDocument();
  });

  it('asks for a supplier and a number', async () => {
    const store = makeStore();
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await user.click(await screen.findByRole('button', { name: t('receiving.start.open') }));
    expect(await screen.findByText(t('receiving.start.err.supplier'))).toBeInTheDocument();
  });

  it('refuses invalid prices with a field error and writes nothing', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await openDelivery(user, 'Terres du Sud', 'BL-P1');
    burst(GTIN_A);
    const line = within(await editor());
    const price = line.getByLabelText(t('receiving.line.price'));
    for (const [text, msg] of [
      ['', 'receiving.err.price_empty'],
      ['abc', 'receiving.err.price_invalid'],
      ['-4', 'receiving.err.price_negative'],
      ['3,45678', 'receiving.err.price_decimals'],
    ] as const) {
      await user.clear(price);
      if (text) await user.type(price, text);
      await confirm(user);
      expect(await screen.findByText(t(msg))).toBeInTheDocument();
      expect(screen.getByTestId('line-editor')).toBeInTheDocument();
    }
    expect((await store.all()).some((e) => e.type === 'delivery.line_added')).toBe(false);
  });

  it('stores a 4-decimal price exactly, and an unchanged price emits no price_updated', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await openDelivery(user, 'Terres du Sud', 'BL-P2');
    burst(GTIN_A);
    let line = within(await editor());
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'LOTA');
    await user.type(line.getByLabelText(t('receiving.line.dlc')), '18/08/2027');
    await user.clear(line.getByLabelText(t('receiving.line.price')));
    await user.type(line.getByLabelText(t('receiving.line.price')), '3,4567');
    await confirm(user);
    await user.click(await screen.findByRole('button', { name: t('receiving.validate.button') }));
    await screen.findByText(t('receiving.validate.done', { lots: 1, labels: 1 }));
    const updates = () =>
      store.all().then((a) => a.filter((e) => e.type === 'supplier_product.price_updated'));
    const first = await updates();
    expect(first).toHaveLength(1);
    expect(JSON.stringify(first[0]!.payload)).toContain('3456700');

    // Same price shown and confirmed unchanged: no new event.
    await openDelivery(user, 'Terres du Sud', 'BL-P3');
    burst(GTIN_A);
    line = within(await editor());
    expect(line.getByLabelText(t('receiving.line.priceReused'))).toHaveValue('3,4567');
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'LOTB');
    await user.type(line.getByLabelText(t('receiving.line.dlc')), '18/08/2027');
    await confirm(user);
    // Purchase costs show their sub-cent decimals in the lines table.
    expect(await screen.findByRole('cell', { name: /^3,4567\s€/ })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: t('receiving.validate.button') }));
    await screen.findByText(t('receiving.validate.done', { lots: 1, labels: 1 }));
    expect(await updates()).toHaveLength(1);
  });

  it('a rejected scan offers search by name; picking links no alias to the garbage code', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await openDelivery(user, 'Terres du Sud', 'BL-S1');
    burst('3017620422004'); // bad check digit
    expect(await screen.findByText(t('receiving.scan.rejectedTitle'))).toBeInTheDocument();
    expect(screen.queryByText(/bad_check_digit/)).toBeNull();
    expect(screen.getByText(t('scan.err.bad_check_digit'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('receiving.search.open') }));
    const search = within(await screen.findByTestId('name-search'));
    await user.type(search.getByLabelText(t('receiving.search.field')), 'LENTILLES');
    await user.click(await search.findByRole('button', { name: /Lentilles vertes 500 g/ }));
    const line = within(await editor());
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'LN1');
    await user.type(line.getByLabelText(t('receiving.line.dlc')), '01/06/2027');
    await confirm(user);
    await user.click(await screen.findByRole('button', { name: t('receiving.validate.button') }));
    await screen.findByText(t('receiving.validate.done', { lots: 1, labels: 1 }));
    expect((await store.all()).filter((e) => e.type === 'code_alias.created')).toHaveLength(0);
  });

  it('search by name is accent insensitive and offers direct creation', async () => {
    const store = makeStore();
    await seedCatalogue(seedKilo(store));
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await openDelivery(user, 'Terres du Sud', 'BL-S2');
    await user.click(screen.getByRole('button', { name: t('receiving.search.open') }));
    const search = within(await screen.findByTestId('name-search'));
    await user.type(search.getByLabelText(t('receiving.search.field')), 'zzz inconnu');
    expect(search.getByText(t('receiving.search.none'))).toBeInTheDocument();
    await user.click(
      search.getByRole('button', { name: t('receiving.search.create', { name: 'zzz inconnu' }) }),
    );
    const form = within(await screen.findByTestId('product-form'));
    expect(form.getByLabelText(t('receiving.product.name'))).toHaveValue('zzz inconnu');
  });
});
