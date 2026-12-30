/** Review round 3, R2: what a validation made elsewhere leaves unrecorded is said, never dropped. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createKilo, MemoryEventStore } from '@kilo/db';
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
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

afterEach(() => {
  localStorage.clear();
});

const COMPLETE = gs1(GTIN_A14, '270818', 'LOT42');
const NAME = 'Lentilles vertes 500 g';
const UNKNOWN = '5000112637922';
const TITLE = 'Réception BL-G déjà validée';
const KEPT = 'Le code est gardé pour la prochaine réception.';
const edit = (changes: string) =>
  `${NAME} : modification non enregistrée (${changes}). La ligne est peut-être déjà en stock avec ses anciennes valeurs, à vérifier dans le détail de la réception.`;

async function openDelivery(user: ReturnType<typeof userEvent.setup>, number: string) {
  await user.selectOptions(
    await screen.findByLabelText(t('receiving.start.supplier')),
    'Terres du Sud',
  );
  await user.type(screen.getByLabelText(t('receiving.start.number')), number);
  await user.click(screen.getByRole('button', { name: t('receiving.start.open') }));
  await screen.findByRole('textbox', { name: t('receiving.scanfield.inputLabel') });
}

/** A delivery open here; `validation()` is the log once another device validated it. */
async function opened() {
  const store = makeStore();
  const kilo = seedKilo(store);
  const catalogue = await seedCatalogue(kilo);
  const user = userEvent.setup();
  renderApp(store, 'reception');
  await openDelivery(user, 'BL-G');
  const validation = async () => {
    const other = new MemoryEventStore({ storeId: 's', deviceId: 'other' });
    await other.importRemote(await store.all());
    const away = createKilo({ store: other, clock: CLOCK, actor: 'other' });
    const [deliveryId] = [...(await away.state()).deliveries.keys()];
    // A delivery without a line cannot be validated: the other device brings one.
    if ((await away.state()).activeLines(deliveryId!).length === 0) {
      await away.addLine(deliveryId!, {
        supplierProductId: catalogue.sp.id,
        packCount: 1,
        priceMicros: 12_500_000,
        lotNumber: 'AILLEURS',
        expiry: '2027-01-01',
        expiryKind: 'DLC',
      });
    }
    expect((await away.validateDelivery(deliveryId!)).ok).toBe(true);
    return other.all();
  };
  const sync = async () => {
    const events = await validation();
    await act(async () => void (await store.importRemote(events)));
  };
  /** The validation is in the log but the screen has not redrawn when the gesture comes. */
  const race = async (gesture: () => void) => {
    const events = await validation();
    await act(async () => {
      await store.importRemote(events);
      gesture();
    });
  };
  return { store, user, kilo, catalogue, sync, race };
}

const editor = async () => within(await screen.findByTestId('line-editor'));
const lineEvents = async (store: MemoryEventStore) =>
  (await store.all()).filter((e) => /^delivery\.line_/.test(e.type) && e.deviceId === 'd');
const notice = () => screen.findByText(TITLE);
const noNotice = () => expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
/** Back on the list of deliveries. */
const left = () => screen.findByLabelText(t('receiving.start.supplier'));
const dismiss = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: t('common.ok') }));

describe('a scan refused because the delivery is no longer open', () => {
  it('keeps a complete scan for the next delivery and says so', async () => {
    const { store, race } = await opened();
    await race(() => burst(COMPLETE));
    expect(await notice()).toBeInTheDocument();
    expect(screen.getByText(/code 01/)).toBeInTheDocument();
    expect(screen.getByText(KEPT)).toBeInTheDocument();
    expect(within(await screen.findByTestId('held-codes')).getByText(/01/)).toBeInTheDocument();
    expect(await lineEvents(store)).toHaveLength(0);
  });

  it('keeps an incomplete scan too', async () => {
    const { race } = await opened();
    await race(() => burst(GTIN_A));
    expect(await notice()).toBeInTheDocument();
    expect(screen.getByText(`code ${GTIN_A}`)).toBeInTheDocument();
    expect(await screen.findByTestId('held-codes')).toHaveTextContent(GTIN_A);
  });
});

describe('a refused edit', () => {
  it('of a recorded line names the change and keeps no code', async () => {
    const { store, user, race } = await opened();
    burst(COMPLETE);
    const card = within(await screen.findByRole('article'));
    await user.click(card.getByRole('button', { name: `${t('receiving.lines.edit')} : ${NAME}` }));
    const line = await editor();
    await user.clear(line.getByLabelText(t('receiving.line.lot')));
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'CORRIGE');
    const save = line.getByRole('button', { name: t('receiving.lines.save') });
    await race(() => fireEvent.click(save));
    expect(await notice()).toBeInTheDocument();
    expect(screen.getByText(edit('lot CORRIGE'))).toBeInTheDocument();
    expect(screen.queryByText(KEPT)).not.toBeInTheDocument();
    await left();
    expect(screen.queryByTestId('held-codes')).not.toBeInTheDocument();
    expect((await lineEvents(store)).map((e) => e.type)).toEqual(['delivery.line_added']);
  });

  it('keeps a refused new line', async () => {
    const { store, user, race } = await opened();
    burst(GTIN_A);
    const line = await editor();
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'M1');
    await user.type(line.getByLabelText(t('receiving.line.dlc')), '01/06/2027');
    const confirm = line.getByRole('button', { name: t('receiving.line.confirm') });
    await race(() => fireEvent.click(confirm));
    expect(await notice()).toBeInTheDocument();
    expect(screen.getByText(/quantité 12 pièces · lot M1 · D[LD][CM] 01\/06\/2027/)).toBeVisible();
    expect(await screen.findByTestId('held-codes')).toHaveTextContent(GTIN_A);
    expect(await lineEvents(store)).toHaveLength(0);
  });
});

describe('a validation arriving by sync', () => {
  it('says that a change of product on a recorded line was lost, without its code', async () => {
    const { user, sync } = await opened();
    burst(COMPLETE);
    const card = within(await screen.findByRole('article'));
    const name = `${t('receiving.lines.edit')} : ${NAME}`;
    await user.click(card.getByRole('button', { name }));
    await user.click(screen.getByRole('button', { name: t('receiving.wrongProduct') }));
    await sync();
    expect(await notice()).toBeInTheDocument();
    expect(screen.getByText(/changement de produit non enregistré/)).toBeInTheDocument();
    expect(screen.queryByTestId('held-codes')).not.toBeInTheDocument();
  });

  async function editing() {
    const all = await opened();
    burst(COMPLETE);
    const card = within(await screen.findByRole('article'));
    const name = `${t('receiving.lines.edit')} : ${NAME}`;
    await all.user.click(card.getByRole('button', { name }));
    return { ...all, line: await editor() };
  }

  it('says which change of a recorded line was lost, without keeping its code', async () => {
    const { user, sync, line } = await editing();
    await user.clear(line.getByLabelText(t('receiving.line.lot')));
    await sync();
    expect(await notice()).toBeInTheDocument();
    expect(screen.getByText(edit('lot effacé'))).toBeInTheDocument();
    expect(screen.queryByTestId('held-codes')).not.toBeInTheDocument();
  });

  it('keeps one code per parcel scanned onto a recorded line during the edit', async () => {
    const { sync } = await editing();
    // Two more parcels, read apart from one another.
    burst(COMPLETE);
    await new Promise((r) => setTimeout(r, 120));
    burst(COMPLETE);
    const line = within(screen.getByTestId('line-editor'));
    await waitFor(() => expect(line.getByText('3')).toBeInTheDocument());
    await sync();
    expect(await notice()).toBeInTheDocument();
    expect(screen.getByText(edit('quantité 36 pièces'))).toBeInTheDocument();
    expect(screen.getByText('Les 2 codes sont gardés pour la prochaine réception.')).toBeVisible();
    expect(await screen.findByTestId('held-codes')).toHaveTextContent('2 codes en attente');
  });

  it('names the typed values of an open line and keeps its code', async () => {
    const { user, sync } = await opened();
    burst(GTIN_A);
    const line = await editor();
    await user.type(line.getByLabelText(t('receiving.line.lot')), 'M2');
    await sync();
    expect(await notice()).toBeInTheDocument();
    expect(screen.getByText(`${NAME} · quantité 12 pièces · lot M2`)).toBeInTheDocument();
    expect(screen.getByText(KEPT)).toBeInTheDocument();
    expect(await screen.findByTestId('held-codes')).toHaveTextContent(GTIN_A);
  });

  it('counts a scanned line with nothing typed: the parcel was not recorded', async () => {
    const { sync } = await opened();
    burst(GTIN_A);
    await editor();
    await sync();
    expect(await notice()).toBeInTheDocument();
    expect(screen.getByText(`${NAME} · quantité 12 pièces`)).toBeInTheDocument();
  });

  it('says nothing for an existing line opened and left untouched', async () => {
    const { user, sync } = await opened();
    burst(COMPLETE);
    const card = within(await screen.findByRole('article'));
    await user.click(card.getByRole('button', { name: `${t('receiving.lines.edit')} : ${NAME}` }));
    await editor();
    await sync();
    await left();
    noNotice();
    expect(screen.queryByTestId('held-codes')).not.toBeInTheDocument();
  });

  it('says nothing when nothing was waiting', async () => {
    const { sync } = await opened();
    burst(COMPLETE);
    await screen.findByRole('article');
    await sync();
    await left();
    noNotice();
  });

  it('names the product typed in an open product sheet and keeps the code', async () => {
    const { user, sync } = await opened();
    burst(UNKNOWN);
    const form = within(await screen.findByTestId('product-form'));
    await user.type(form.getByLabelText(t('receiving.product.name')), 'Pois cassés');
    await sync();
    expect(await notice()).toBeInTheDocument();
    expect(screen.getByText(`Pois cassés · code ${UNKNOWN}`)).toBeInTheDocument();
    expect(await screen.findByTestId('held-codes')).toHaveTextContent(UNKNOWN);
  });

  it('says nothing for a product sheet opened by hand and left empty', async () => {
    const { user, sync } = await opened();
    await user.click(screen.getByRole('button', { name: t('receiving.search.open') }));
    await user.click(screen.getByRole('button', { name: t('receiving.search.createEmpty') }));
    await screen.findByTestId('product-form');
    await sync();
    await left();
    noNotice();
  });

  it('counts a reference form with a typed price', async () => {
    const { user, sync, kilo, catalogue } = await opened();
    await act(
      async () =>
        void (await kilo.createSupplierProduct({
          supplierId: catalogue.other.id,
          productId: catalogue.packaged.id,
          gtin: '4006381333931',
          packSizeUnits: 6_000,
          purchasePriceHtMicros: 5_000_000,
        })),
    );
    burst('4006381333931');
    const form = within(await screen.findByTestId('reference-form'));
    await user.type(form.getByLabelText(t('receiving.product.price')), '9');
    await sync();
    expect(await notice()).toBeInTheDocument();
    expect(screen.getByText(`${NAME} · code 4006381333931`)).toBeInTheDocument();
  });

  it('keeps the notice until it is dismissed', async () => {
    const { user, sync } = await opened();
    burst(GTIN_A);
    await editor();
    await sync();
    await notice();
    await openDelivery(user, 'BL-H');
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    // The code is offered in the next delivery.
    expect(screen.getByTestId('held-codes')).toHaveTextContent(GTIN_A);
    await dismiss(user);
    await waitFor(noNotice);
  });
});
