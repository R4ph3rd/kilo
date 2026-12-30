import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KiloError } from '@kilo/db';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { validatedMessage } from './model';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { fakeCamera, removeCamera, view } from '../../test/camera';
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

vi.mock('../../lib/cameraFrame', () => ({ grabFrame: () => ({}) }));
vi.mock('../../lib/barcodeDecoder', () => ({ decodeImage: async () => view.code }));

type User = ReturnType<typeof userEvent.setup>;
type Store = ReturnType<typeof makeStore>;

afterEach(removeCamera);

const pause = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

async function openDelivery(user: User, number: string, supplier = 'Terres du Sud') {
  await user.selectOptions(await screen.findByLabelText(t('receiving.start.supplier')), supplier);
  await user.type(screen.getByLabelText(t('receiving.start.number')), number);
  await user.click(screen.getByRole('button', { name: t('receiving.start.open') }));
  await screen.findByText(t('receiving.step.scan'));
}

async function setup(seed = true) {
  const store = makeStore();
  const catalogue = seed ? await seedCatalogue(seedKilo(store)) : undefined;
  const user = userEvent.setup();
  renderApp(store, 'reception');
  return { store, user, catalogue: catalogue! };
}

const lines = async (store: Store) => {
  const state = await seedKilo(store).state();
  return [...state.deliveries.keys()].flatMap((id) => state.activeLines(id));
};
const aliases = async (store: Store) => [...(await seedKilo(store).state()).codeAliases.values()];
const openCamera = async (user: User) => {
  await user.click(screen.getByRole('button', { name: t('receiving.camera.open') }));
  return within(await screen.findByTestId('receiving-camera'));
};

const COMPLETE = gs1(GTIN_A14, '270818', 'LOT42');

describe('camera scan in receiving', () => {
  it('counts a code held in view once, again after it left, and on « Ajouter un colis »', async () => {
    fakeCamera();
    const { store, user } = await setup();
    await openDelivery(user, 'BL-C1');
    const overlay = await openCamera(user);
    view.code = COMPLETE;
    expect(await overlay.findByText('Lentilles vertes 500 g')).toBeInTheDocument();
    expect(overlay.getByText(t('receiving.count.line', { count: 1 }))).toBeInTheDocument();
    await pause(800);
    expect((await lines(store)).map((l) => l.packCount)).toEqual([1]);

    view.code = null;
    await pause(1600);
    view.code = COMPLETE;
    await waitFor(async () => expect((await lines(store))[0]?.packCount).toBe(2));

    await user.click(overlay.getByRole('button', { name: t('receiving.camera.addPack') }));
    await waitFor(async () => expect((await lines(store))[0]?.packCount).toBe(3));

    await user.click(overlay.getByRole('button', { name: t('receiving.added.undo') }));
    await waitFor(async () => expect((await lines(store))[0]?.packCount).toBe(2));
    // Nothing is in stock before the validation.
    expect(await seedKilo(store).queries.register({})).toHaveLength(0);
  });

  it('stops the tracks on close, in the background and on navigation', async () => {
    const camera = fakeCamera();
    const { user } = await setup();
    await openDelivery(user, 'BL-C2');

    const overlay = await openCamera(user);
    await waitFor(() => expect(camera.getUserMedia).toHaveBeenCalledTimes(1));
    await user.click(overlay.getByRole('button', { name: t('receiving.camera.close') }));
    expect(camera.stops).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('receiving-camera')).toBeNull();

    await openCamera(user);
    await waitFor(() => expect(camera.getUserMedia).toHaveBeenCalledTimes(2));
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(camera.stops).toHaveBeenCalledTimes(2);
    hidden.mockReturnValue('visible');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(camera.getUserMedia).toHaveBeenCalledTimes(3));
    hidden.mockRestore();

    await pause(50);
    act(() => {
      window.location.hash = '#/register';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await waitFor(() => expect(camera.stops).toHaveBeenCalledTimes(3));
  });

  it('offers the torch only when the camera has one', async () => {
    const camera = fakeCamera({ torch: true });
    const { user } = await setup();
    await openDelivery(user, 'BL-C3');
    const overlay = await openCamera(user);
    await user.click(await overlay.findByRole('button', { name: t('receiving.camera.torch') }));
    expect(camera.torch).toHaveBeenCalledWith({ advanced: [{ torch: true }] });
  });

  it.each([
    ['NotAllowedError', 'denied'],
    ['NotFoundError', 'missing'],
    ['NotReadableError', 'busy'],
  ])('camera %s: a clear message and manual entry', async (failure, kind) => {
    fakeCamera({ failure });
    const { user } = await setup();
    await openDelivery(user, 'BL-C4');
    const overlay = await openCamera(user);
    expect(
      (await overlay.findAllByText(t(`receiving.camera.error.${kind}`))).length,
    ).toBeGreaterThan(0);
    await user.click(overlay.getByRole('button', { name: t('receiving.camera.manual') }));
    expect(screen.queryByTestId('receiving-camera')).toBeNull();
    await waitFor(() => expect(screen.getByLabelText('Code scanné')).toHaveFocus());
  });

  it('without any camera API, says so', async () => {
    const { user } = await setup();
    await openDelivery(user, 'BL-C5');
    const overlay = await openCamera(user);
    expect(
      (await overlay.findAllByText(t('receiving.camera.error.missing'))).length,
    ).toBeGreaterThan(0);
  });

  it('holds on an unknown code until the person decides, then creates the sheet', async () => {
    fakeCamera();
    const { store, user } = await setup();
    await openDelivery(user, 'BL-C6');
    const overlay = await openCamera(user);
    view.code = 'FOURN-QR-9';
    expect(await overlay.findByText(t('receiving.camera.unknown'))).toBeInTheDocument();
    expect(overlay.getByRole('button', { name: t('receiving.link.open') })).toBeInTheDocument();
    // Another parcel in view does not replace the code that waits.
    view.code = COMPLETE;
    await pause(600);
    expect(await lines(store)).toHaveLength(0);
    await user.click(overlay.getByRole('button', { name: t('receiving.camera.create') }));
    expect(screen.queryByTestId('receiving-camera')).toBeNull();
    expect(screen.getByTestId('product-form')).toBeInTheDocument();
  });
});

describe('unknown code (never dropped)', () => {
  it('creates product, reference and code in one write', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'BL-U1');
    burst('FOURN-ABC-123');
    const form = within(await screen.findByTestId('product-form'));
    await user.type(form.getByLabelText(t('receiving.product.name')), 'Miel 250 g');
    await user.type(form.getByLabelText(t('receiving.product.packSize.piece')), '6');
    await user.type(form.getByLabelText(t('receiving.product.price')), '18,60');
    await user.click(form.getByLabelText(t('receiving.product.allergens.none')));
    await user.click(form.getByRole('button', { name: t('receiving.product.submit') }));
    await screen.findByTestId('line-editor');
    expect((await aliases(store)).map((a) => a.rawCode)).toEqual(['FOURN-ABC-123']);
  });

  it('« Associer à un produit existant » links the code to the chosen product', async () => {
    const { store, user, catalogue } = await setup();
    await openDelivery(user, 'BL-U2');
    burst('FOURN-ABC-123');
    await user.click(await screen.findByRole('button', { name: t('receiving.link.open') }));
    const search = within(await screen.findByTestId('name-search'));
    expect(search.getByText(t('receiving.search.withCode'))).toBeInTheDocument();
    await user.type(search.getByLabelText(t('receiving.search.field')), 'lentilles');
    await user.click(await search.findByRole('button', { name: /Lentilles vertes/ }));
    await screen.findByTestId('line-editor');
    expect(await aliases(store)).toMatchObject([
      { rawCode: 'FOURN-ABC-123', supplierProductId: catalogue.sp.id },
    ]);
  });

  it('keeps the code through « Créer la fiche » from the name search', async () => {
    const { user } = await setup();
    await openDelivery(user, 'BL-U3');
    burst('FOURN-ABC-123');
    await user.click(await screen.findByRole('button', { name: t('receiving.link.open') }));
    const search = within(await screen.findByTestId('name-search'));
    await user.click(search.getByRole('button', { name: t('receiving.search.close') }));
    expect(screen.getByTestId('product-form')).toBeInTheDocument();
  });

  it('for a new supplier, links through a new reference', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'BL-U4', 'Bio Plaine');
    burst('FOURN-XYZ');
    await user.click(await screen.findByRole('button', { name: t('receiving.link.open') }));
    const search = within(await screen.findByTestId('name-search'));
    await user.type(search.getByLabelText(t('receiving.search.field')), 'lentilles');
    await user.click(await search.findByRole('button', { name: /Lentilles vertes/ }));
    const form = within(await screen.findByTestId('reference-form'));
    expect(await aliases(store)).toHaveLength(0);
    await user.click(form.getByRole('button', { name: t('receiving.other.confirm') }));
    await screen.findByTestId('line-editor');
    expect((await aliases(store)).map((a) => a.rawCode)).toEqual(['FOURN-XYZ']);
  });

  it('a code that cannot be remembered says so', async () => {
    const { user } = await setup();
    await openDelivery(user, 'BL-U5');
    // The symbology identifier proves GS1: a lot alone names no product.
    burst(']C110LOTONLY');
    expect(await screen.findByText(t('receiving.notRememberable.title'))).toBeInTheDocument();
  });

  it('takes a bare « 10245 » for a supplier code: no lot prefilled on the sheet or the line', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'BL-U7');
    burst('10245');
    const form = within(await screen.findByTestId('product-form'));
    expect(screen.queryByText(t('receiving.notRememberable.title'))).toBeNull();
    expect(screen.queryByDisplayValue('245')).toBeNull();
    await user.type(form.getByLabelText(t('receiving.product.name')), 'Miel 250 g');
    await user.type(form.getByLabelText(t('receiving.product.packSize.piece')), '6');
    await user.type(form.getByLabelText(t('receiving.product.price')), '18,60');
    await user.click(form.getByLabelText(t('receiving.product.allergens.none')));
    await user.click(form.getByRole('button', { name: t('receiving.product.submit') }));
    const line = within(await screen.findByTestId('line-editor'));
    expect(line.getByLabelText(t('receiving.line.lot'))).toHaveValue('');
    expect((await aliases(store)).map((a) => a.rawCode)).toEqual(['10245']);
  });

  it('code_taken names the owner', () => {
    const error = new KiloError('code_taken', 'taken', undefined, {
      ownerProductName: 'Riz',
    });
    expect(errorMessage(error)).toBe(t('error.code_taken.named', { name: 'Riz' }));
  });

  it('shows the codes not remembered after the validation', async () => {
    const { store, user, catalogue } = await setup();
    const kilo = seedKilo(store);
    const other = await kilo.createProduct({
      name: 'Pois cassés',
      category: 'Vrac',
      kind: 'bulk',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    const ref = await kilo.createSupplierProduct({
      supplierId: catalogue.supplier.id,
      productId: other.id,
      packSizeGrams: 5_000,
      purchasePriceHtMicros: 9_000_000,
    });
    await openDelivery(user, 'BL-U6');
    const [deliveryId] = [...(await seedKilo(store).state()).deliveries.keys()];
    await kilo.addLine(deliveryId!, {
      supplierProductId: ref.id,
      packCount: 1,
      priceMicros: 9_000_000,
      scannedCode: GTIN_A,
    });
    await user.click(screen.getByRole('button', { name: t('receiving.validate.button') }));
    expect(await screen.findByText(t('receiving.notRemembered.title'))).toBeInTheDocument();
    expect(screen.getByText(/Lentilles vertes 500 g/)).toBeInTheDocument();
  });
});

describe('D1: what a scan adds', () => {
  it('the same code, lot and date adds a pack; undo gives it back; another lot is a new line', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'BL-D1');
    burst(COMPLETE);
    burst(COMPLETE);
    await waitFor(async () => expect((await lines(store))[0]?.packCount).toBe(2));
    expect(await lines(store)).toHaveLength(1);
    await user.click(await screen.findByRole('button', { name: t('receiving.added.undo') }));
    await waitFor(async () => expect((await lines(store))[0]?.packCount).toBe(1));
    burst(gs1(GTIN_A14, '270818', 'LOT43'));
    await waitFor(async () => expect(await lines(store)).toHaveLength(2));
  });

  it('marks a price reused from the last receipt, in the table and on the phone card', async () => {
    const { user } = await setup();
    await openDelivery(user, 'BL-D2');
    burst(COMPLETE);
    await screen.findByRole('cell', { name: 'LOT42' });
    expect(screen.queryByText(t('receiving.price.reused'))).toBeNull();
    await user.click(screen.getByRole('button', { name: t('receiving.validate.button') }));
    await screen.findByText(validatedMessage(1, 1));

    await openDelivery(user, 'BL-D3');
    burst(COMPLETE);
    expect(await screen.findByText(t('receiving.price.reused'))).toBeInTheDocument();
    const card = screen.getByRole('article');
    expect(card).toHaveTextContent(t('receiving.price.reusedLong'));
    fireEvent.click(
      within(card).getByRole('button', {
        name: `${t('receiving.lines.edit')} : Lentilles vertes 500 g`,
      }),
    );
    expect(await screen.findByTestId('line-editor')).toBeInTheDocument();
  });

  it('an incomplete code says what is missing and writes nothing', async () => {
    const { store, user } = await setup();
    await openDelivery(user, 'BL-D4');
    burst(GTIN_A);
    const fields = [t('receiving.missing.lotNumber'), t('receiving.missing.expiry')].join(', ');
    expect(await screen.findByText(t('receiving.missing', { fields }))).toBeInTheDocument();
    expect(await lines(store)).toHaveLength(0);
  });

  it('a weighed-code suggestion says it must be confirmed and adds nothing', async () => {
    const { store, user, catalogue } = await setup();
    const kilo = seedKilo(store);
    const cheese = await kilo.createProduct({
      name: 'Comté',
      category: 'Crèmerie',
      kind: 'bulk',
      saleUnit: 'kg',
      vatBps: 550,
      allergens: [],
    });
    await kilo.createSupplierProduct({
      supplierId: catalogue.supplier.id,
      productId: cheese.id,
      gtin: '2000010012503',
      packSizeGrams: 1_000,
      purchasePriceHtMicros: 9_000_000,
    });
    await openDelivery(user, 'BL-D5');
    burst('2000010025008');
    expect(await screen.findByText(t('receiving.suggestion.weighed'))).toBeInTheDocument();
    expect(await lines(store)).toHaveLength(0);
  });

  it('asks which product when one code fits several', async () => {
    const { store, user, catalogue } = await setup();
    const kilo = seedKilo(store);
    for (const name of ['Noix', 'Amandes']) {
      const product = await kilo.createProduct({
        name,
        category: 'Vrac',
        kind: 'bulk',
        saleUnit: 'kg',
        vatBps: 550,
        allergens: [],
      });
      await kilo.createSupplierProduct({
        supplierId: catalogue.supplier.id,
        productId: product.id,
        supplierCode: 'ART-7',
        packSizeGrams: 5_000,
        purchasePriceHtMicros: 9_000_000,
      });
    }
    await openDelivery(user, 'BL-D6');
    burst('ART-7');
    expect(await screen.findByText(t('receiving.chooseProduct.title'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Noix · / }));
    expect(await screen.findByTestId('line-editor')).toBeInTheDocument();
  });
});
