import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { fakeCamera, removeCamera, view } from '../../test/camera';
import { gs1, GTIN_A14, makeStore, renderApp, seedCatalogue, seedKilo } from '../../test/helpers';
import { validatedMessage } from './model';

vi.mock('../../lib/cameraFrame', () => ({ grabFrame: () => ({}) }));
vi.mock('../../lib/barcodeDecoder', () => ({ decodeImage: async () => view.code }));

type User = ReturnType<typeof userEvent.setup>;
type Store = ReturnType<typeof makeStore>;

afterEach(removeCamera);

/**
 * A HID scanner typing into a field: each key stroke inserts its character at the caret, like a
 * browser does, with the clock held still (see `burst` in the test helpers).
 */
function scanInto(field: HTMLElement, code: string) {
  const el = field as HTMLInputElement;
  // A scanner read starts well after whatever a person typed just before.
  const now = Date.now() + 1000;
  const spy = vi.spyOn(Date, 'now').mockReturnValue(now);
  try {
    act(() => {
      el.focus?.();
      for (const ch of code) {
        if (ch === '\x1d') {
          fireEvent.keyDown(el, { key: ']', code: 'BracketRight', ctrlKey: true });
          continue;
        }
        if (!fireEvent.keyDown(el, { key: ch }) || el === document.body) continue;
        const at = el.selectionStart ?? el.value.length;
        const end = el.selectionEnd ?? at;
        fireEvent.input(el, {
          target: { value: el.value.slice(0, at) + ch + el.value.slice(end) },
        });
        if (el.selectionStart !== null) el.setSelectionRange(at + 1, at + 1);
      }
      fireEvent.keyDown(el, { key: 'Enter' });
    });
  } finally {
    spy.mockRestore();
  }
}

async function setup() {
  const store = makeStore();
  const catalogue = await seedCatalogue(seedKilo(store));
  const user = userEvent.setup();
  renderApp(store, 'reception');
  return { store, user, catalogue };
}

async function openDelivery(user: User, number = 'BL-1', supplier = 'Terres du Sud') {
  await user.selectOptions(await screen.findByLabelText(t('receiving.start.supplier')), supplier);
  await user.type(screen.getByLabelText(t('receiving.start.number')), number);
  await user.click(screen.getByRole('button', { name: t('receiving.start.open') }));
  await screen.findByText(t('receiving.step.scan'));
}

const lines = async (store: Store) => {
  const state = await seedKilo(store).state();
  return [...state.deliveries.keys()].flatMap((id) => state.activeLines(id));
};
const scanField = () => screen.getByLabelText(t('receiving.scanfield.inputLabel'));
const editor = async () => within(await screen.findByTestId('line-editor'));
const field = (scope: ReturnType<typeof within>, label: string) =>
  scope.getByLabelText(label, { selector: 'input' }) as HTMLInputElement;

/** A known packaged product scanned by its barcode: the line waits for lot and date. */
async function openLine(user: User) {
  await openDelivery(user);
  scanInto(scanField(), GTIN_A14);
  return editor();
}

const UNKNOWN = '4006381333931';
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

describe('scanner bursts in the fields of receiving', () => {
  it('writes a code that is nothing else in « N° de lot », replacing the burst', async () => {
    const { user } = await setup();
    const line = await openLine(user);
    const lot = field(line, t('receiving.line.lot'));
    await user.type(lot, 'AB');
    scanInto(lot, 'L2406-77');
    await waitFor(() => expect(lot).toHaveValue('L2406-77'));
    expect(screen.queryByTestId('held-codes')).toBeNull();
  });

  it.each(['10245', '17261231', '1727081810LOT9', '10ABC'])(
    'writes « %s » in « N° de lot » exactly as read, without evidence that it is GS1',
    async (code) => {
      const { user } = await setup();
      const line = await openLine(user);
      const lot = field(line, t('receiving.line.lot'));
      scanInto(lot, code);
      await waitFor(() => expect(lot).toHaveValue(code));
      expect(field(line, t('receiving.line.dlc'))).toHaveValue('');
      expect(screen.queryByTestId('held-codes')).toBeNull();
    },
  );

  it.each([
    ['a symbology identifier', ']C11727081810LOT9'],
    ['a GS separator', '1727081810LOT9\x1d'],
    ['a literal <GS>', '1727081810LOT9<GS>'],
    ['a substitute separator', '1727081810LOT9|'],
    ['the parenthesised form', '(17)270818(10)LOT9'],
  ])('fills lot and date from a GS1 code with %s', async (_, code) => {
    const { user } = await setup();
    const line = await openLine(user);
    scanInto(field(line, t('receiving.line.lot')), code);
    await waitFor(() => expect(field(line, t('receiving.line.lot'))).toHaveValue('LOT9'));
    expect(field(line, t('receiving.line.dlc'))).toHaveValue('18/08/2027');
  });

  it('fills the open line from a scan outside any field only when it is certainly GS1', async () => {
    const { user } = await setup();
    const line = await openLine(user);
    (document.activeElement as HTMLElement).blur();
    scanInto(document.body, '10245');
    const held = await screen.findByTestId('held-codes');
    expect(held).toHaveTextContent('10245');
    expect(field(line, t('receiving.line.lot'))).toHaveValue('');
    expect(within(held).queryByRole('button', { name: t('receiving.held.useAsLot') })).toBeNull();
    (document.activeElement as HTMLElement).blur();
    scanInto(document.body, ']C110LOT9');
    await waitFor(() => expect(field(line, t('receiving.line.lot'))).toHaveValue('LOT9'));
  });

  it('does not fill the open line from a camera read without GS1 evidence', async () => {
    fakeCamera();
    const { user } = await setup();
    const line = await openLine(user);
    await user.click(screen.getByRole('button', { name: t('receiving.camera.open') }));
    await screen.findByTestId('receiving-camera');
    view.code = '1727081810LOT9';
    const held = await screen.findByTestId('held-codes');
    expect(held).toHaveTextContent('1727081810LOT9');
    expect(field(line, t('receiving.line.lot'))).toHaveValue('');
    expect(field(line, t('receiving.line.dlc'))).toHaveValue('');
  });

  it('lets a held code read in « N° de lot » be used as the lot, as read', async () => {
    const { user } = await setup();
    const line = await openLine(user);
    const lot = field(line, t('receiving.line.lot'));
    scanInto(lot, UNKNOWN);
    expect(lot).toHaveValue('');
    await user.click(await screen.findByRole('button', { name: t('receiving.held.useAsLot') }));
    await waitFor(() => expect(lot).toHaveValue(UNKNOWN));
    expect(screen.queryByTestId('held-codes')).toBeNull();
  });

  it('offers « Utiliser comme n° de lot » only for a code read in that field', async () => {
    const { user } = await setup();
    const line = await openLine(user);
    scanInto(field(line, t('receiving.line.origin')), UNKNOWN);
    await screen.findByTestId('held-codes');
    expect(screen.queryByRole('button', { name: t('receiving.held.useAsLot') })).toBeNull();
  });

  it.each([
    'receiving.line.quantityPieces',
    'receiving.line.lot',
    'receiving.line.dlc',
    'receiving.line.origin',
    'receiving.line.price',
  ] as const)(
    'gives %s its value and caret back, and holds the parcel of another code',
    async (label) => {
      const { user, store } = await setup();
      const line = await openLine(user);
      const input = field(line, t(label));
      const value = input.value;
      input.focus();
      const at = Math.min(1, value.length);
      input.setSelectionRange(at, at);
      const caret = input.selectionStart;
      scanInto(input, UNKNOWN);
      expect(input.value).toBe(value);
      expect(input.selectionStart).toBe(caret);
      const held = within(await screen.findByTestId('held-codes'));
      expect(held.getByText(new RegExp(UNKNOWN))).toBeInTheDocument();
      // Nothing to continue while the line is open, and nothing was written.
      expect(held.queryByRole('button', { name: t('receiving.held.continue') })).toBeNull();
      expect(await lines(store)).toHaveLength(0);
    },
  );

  it('adds one pack to the open line made from the same code', async () => {
    const { user } = await setup();
    const line = await openLine(user);
    const lot = field(line, t('receiving.line.lot'));
    await user.type(lot, 'A1');
    scanInto(lot, GTIN_A14);
    const packs = line.getByRole('group', { name: t('receiving.line.packsLabel') });
    await waitFor(() => expect(packs).toHaveTextContent('2'));
    expect(lot).toHaveValue('A1');
    expect(screen.queryByTestId('held-codes')).toBeNull();
  });

  it('continues with the held code once the line is confirmed, and blocks validation until then', async () => {
    const { user, store } = await setup();
    const line = await openLine(user);
    await user.type(field(line, t('receiving.line.lot')), 'A1');
    await user.type(field(line, t('receiving.line.dlc')), '31/12/2027');
    scanInto(field(line, t('receiving.line.lot')), gs1(GTIN_A14, '270818', 'LOT42'));
    await screen.findByTestId('held-codes');
    await user.click(screen.getByRole('button', { name: t('receiving.validate.button') }));
    expect(await screen.findByText(t('receiving.held.blocksValidation'))).toBeInTheDocument();
    await user.click(line.getByRole('button', { name: t('receiving.line.confirm') }));
    await waitFor(async () => expect(await lines(store)).toHaveLength(1));
    await user.click(await screen.findByRole('button', { name: t('receiving.held.continue') }));
    await waitFor(async () => expect(await lines(store)).toHaveLength(2));
    expect(screen.queryByTestId('held-codes')).toBeNull();
    await user.click(screen.getByRole('button', { name: t('receiving.validate.button') }));
    expect(await screen.findByText(validatedMessage(2, 2))).toBeInTheDocument();
  });

  it('keeps the product form: value restored, code held', async () => {
    const { user } = await setup();
    await openDelivery(user);
    scanInto(scanField(), UNKNOWN);
    const form = within(await screen.findByTestId('product-form'));
    const name = field(form, t('receiving.product.name'));
    await user.type(name, 'Pois');
    scanInto(name, '5000112637922');
    expect(name).toHaveValue('Pois');
    await screen.findByTestId('held-codes');
    await user.click(screen.getByRole('button', { name: t('receiving.held.discard') }));
    expect(screen.queryByTestId('held-codes')).toBeNull();
    expect(name).toHaveValue('Pois');
  });

  it('gives every field of the product form its value back', async () => {
    const { user } = await setup();
    await openDelivery(user);
    scanInto(scanField(), UNKNOWN);
    const form = within(await screen.findByTestId('product-form'));
    for (const label of [
      'receiving.product.name',
      'receiving.product.category',
      'receiving.product.origin',
      'receiving.product.packSize.piece',
      'receiving.product.price',
      'product.lowStock',
    ] as const) {
      const input = form.getByLabelText(new RegExp(`^${escape(t(label))}`), {
        selector: 'input',
      }) as HTMLInputElement;
      const value = input.value;
      scanInto(input, '5000112637922');
      expect(input.value, label).toBe(value);
    }
    await waitFor(() =>
      expect(screen.getByTestId('held-codes')).toHaveTextContent(
        t('receiving.held.count', { count: 6 }),
      ),
    );
  });

  it('gives the fields of a new supplier reference their value back', async () => {
    const { user, store } = await setup();
    const kilo = seedKilo(store);
    const other = [...(await kilo.state()).suppliers.values()].find(
      (s) => s.name === 'Bio Plaine',
    )!;
    await openDelivery(user, 'BL-2', other.name);
    scanInto(scanField(), GTIN_A14);
    const form = within(await screen.findByTestId('reference-form'));
    for (const label of ['receiving.product.packSize.piece', 'receiving.product.price'] as const) {
      const input = form.getByLabelText(new RegExp(`^${escape(t(label))}`), {
        selector: 'input',
      }) as HTMLInputElement;
      const value = input.value;
      scanInto(input, UNKNOWN);
      expect(input.value, label).toBe(value);
    }
    await screen.findByTestId('held-codes');
  });

  it('gives the supplier list, date and new supplier name their value back', async () => {
    const { user } = await setup();
    await user.click(await screen.findByRole('button', { name: t('receiving.start.newSupplier') }));
    const name = screen.getByLabelText(t('receiving.start.supplierName'));
    const date = screen.getByLabelText(t('receiving.start.date')) as HTMLInputElement;
    const supplier = screen.getByLabelText(t('receiving.start.supplier')) as HTMLSelectElement;
    const day = date.value;
    scanInto(name, UNKNOWN);
    scanInto(date, UNKNOWN);
    const chosen = supplier.value;
    // Type-ahead of a list: the key strokes move the choice.
    fireEvent.keyDown(supplier, { key: 'B' });
    fireEvent.change(supplier, { target: { value: 'Bio Plaine' } });
    for (const ch of 'IO12') fireEvent.keyDown(supplier, { key: ch });
    fireEvent.keyDown(supplier, { key: 'Enter' });
    expect(name).toHaveValue('');
    expect(date.value).toBe(day);
    expect(supplier.value).toBe(chosen);
  });

  it('holds a code typed by the scanner in the name search', async () => {
    const { user } = await setup();
    await openDelivery(user);
    await user.click(screen.getByRole('button', { name: t('receiving.search.open') }));
    const search = screen.getByPlaceholderText(t('receiving.search.field'));
    await user.type(search, 'Len');
    scanInto(search, UNKNOWN);
    expect(search).toHaveValue('Len');
    await screen.findByTestId('held-codes');
  });

  it('keeps a code scanned in the delivery form for the delivery', async () => {
    const { user } = await setup();
    const number = await screen.findByLabelText(t('receiving.start.number'));
    await user.type(number, 'BL-9');
    scanInto(number, UNKNOWN);
    expect(number).toHaveValue('BL-9');
    await screen.findByTestId('held-codes');
    await user.selectOptions(screen.getByLabelText(t('receiving.start.supplier')), 'Terres du Sud');
    await user.click(screen.getByRole('button', { name: t('receiving.start.open') }));
    await user.click(await screen.findByRole('button', { name: t('receiving.held.continue') }));
    expect(await screen.findByTestId('product-form')).toBeInTheDocument();
  });

  it('leaves typing, pasting, held keys and phone keyboards alone', async () => {
    const { user } = await setup();
    const line = await openLine(user);
    const lot = field(line, t('receiving.line.lot'));
    // Slow typing, then Enter.
    await userEvent.setup({ delay: 80 }).type(lot, '12345');
    fireEvent.keyDown(lot, { key: 'Enter' });
    // Paste: a shortcut and no key strokes.
    await user.click(lot);
    await user.paste(UNKNOWN);
    fireEvent.keyDown(lot, { key: 'Enter' });
    expect(lot).toHaveValue(`12345${UNKNOWN}`);
    // A key held down repeats; predictive input sends unidentified keys and whole words.
    for (let i = 0; i < 8; i++) fireEvent.keyDown(lot, { key: '1', repeat: true });
    fireEvent.keyDown(lot, { key: 'Enter' });
    for (let i = 0; i < 8; i++) fireEvent.keyDown(lot, { key: 'Unidentified', keyCode: 229 });
    fireEvent.input(lot, { target: { value: 'Pommes' } });
    fireEvent.keyDown(lot, { key: 'Enter' });
    expect(lot).toHaveValue('Pommes');
    expect(screen.queryByTestId('held-codes')).toBeNull();
  });

  it('names a held camera read in the overlay', async () => {
    fakeCamera();
    const { user } = await setup();
    await openLine(user);
    await user.click(screen.getByRole('button', { name: t('receiving.camera.open') }));
    const overlay = within(await screen.findByTestId('receiving-camera'));
    view.code = UNKNOWN;
    expect(await overlay.findByText(t('receiving.held.camera'))).toBeInTheDocument();
  });
});

describe('validation message', () => {
  it('uses the French singular and plural', () => {
    expect(validatedMessage(1, 1)).toBe('1 lot créé, 1 étiquette en file');
    expect(validatedMessage(20, 0)).toBe('20 lots créés, 0 étiquette en file');
  });
});
