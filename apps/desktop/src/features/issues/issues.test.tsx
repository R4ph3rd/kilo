import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createKilo, MemoryEventStore, type Kilo } from '@kilo/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { holdWrites, twoTaps } from '../../test/held';
import { CLOCK, MANAGER, makeStore, renderApp, seedCatalogue, seedKilo } from '../../test/helpers';
import { deviceName } from './model';

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
});

const wait = { timeout: 5000 };
type Store = MemoryEventStore;

const phone = async (store: Store) => {
  const other = new MemoryEventStore({ storeId: 's', deviceId: 'mobile-ab12' });
  await other.importRemote(await store.all());
  return { other, kilo: createKilo({ store: other, clock: CLOCK, actor: 'phone' }) };
};
const sync = async (from: Store, to: Store) =>
  act(async () => void (await to.importRemote(await from.all())));

async function addLine(kilo: Kilo, deliveryId: string, lot: string) {
  const [sp] = [...(await kilo.state()).supplierProducts.values()];
  await kilo.addLine(deliveryId, {
    supplierProductId: sp!.id,
    packCount: 2,
    priceMicros: 1_000_000,
    lotNumber: lot,
    expiry: '2027-08-18',
    expiryKind: 'DLC',
  });
}

/** The delivery BL-9: a phone adds a line while the till validates without it. */
async function lineLeftOut() {
  const store = makeStore();
  const kilo = seedKilo(store);
  const { supplier } = await seedCatalogue(kilo);
  const delivery = await kilo.openDelivery({
    supplierId: supplier.id,
    number: 'BL-9',
    date: '2027-03-01',
  });
  await addLine(kilo, delivery.id, 'L-TILL');
  const { other, kilo: away } = await phone(store);
  await addLine(away, delivery.id, 'L-PHONE');
  expect((await kilo.validateDelivery(delivery.id)).ok).toBe(true);
  await store.importRemote(await other.all());
  return { store, deliveryId: delivery.id };
}

/** The same delivery validated by the till and by the phone, both offline. */
async function validatedTwice() {
  const store = makeStore();
  const kilo = seedKilo(store);
  const { supplier } = await seedCatalogue(kilo);
  const delivery = await kilo.openDelivery({
    supplierId: supplier.id,
    number: 'BL-2',
    date: '2027-03-01',
  });
  await addLine(kilo, delivery.id, 'L1');
  const { other, kilo: away } = await phone(store);
  expect((await away.validateDelivery(delivery.id)).ok).toBe(true);
  expect((await kilo.validateDelivery(delivery.id)).ok).toBe(true);
  await store.importRemote(await other.all());
  return { store, deliveryId: delivery.id };
}

async function openDetail(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    (await screen.findAllByRole('button', { name: t('receiving.list.detail') }, wait))[0]!,
  );
  return within(screen.getByRole('dialog'));
}

describe('warnings of a delivery handled on two devices', () => {
  it('marks the delivery and says what, where, how much and what to do', async () => {
    const { store } = await lineLeftOut();
    const user = userEvent.setup();
    renderApp(store, 'reception');
    expect((await screen.findAllByText(t('issues.mark'), {}, wait)).length).toBeGreaterThan(0);
    const detail = await openDetail(user);
    const card = within(await detail.findByTestId('issue-case'));
    expect(card.getByText(t('issues.line_not_stocked.title'))).toBeInTheDocument();
    expect(card.getByText(t('issues.line_not_stocked.what'))).toBeInTheDocument();
    expect(card.getByText(/un téléphone \(réf\. ab12\) : .*L-PHONE/)).toHaveTextContent(
      /pièces?, lot L-PHONE, DLC \/ DDM 18\/08\/2027/,
    );
    expect(card.getByText(/^Que faire : /)).toBeInTheDocument();
  });

  it('closes a case once with a note, the dialog locked while it writes', async () => {
    const { store } = await validatedTwice();
    const user = userEvent.setup();
    renderApp(store, 'reception');
    const detail = await openDetail(user);
    await user.click(await detail.findByRole('button', { name: t('issues.settle') }));
    const dialog = within(screen.getByRole('dialog'));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(dialog.getByText(t('issues.settle.body'))).toBeInTheDocument();
    const save = dialog.getByRole('button', { name: t('issues.settle') });
    expect(save).toBeDisabled();
    await user.type(dialog.getByRole('textbox'), 'Compté, stock corrigé');
    const held = holdWrites(store);
    twoTaps(save);
    expect(dialog.getByRole('textbox')).toBeDisabled();
    expect(save).toBeDisabled();
    expect(dialog.getByRole('button', { name: t('common.cancel') })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await held.release();
    await waitFor(() => expect(screen.queryByText(t('issues.validated_twice.title'))).toBeNull());
    const settled = (await store.all()).filter((e) => e.type === 'issue.settled');
    expect(settled).toHaveLength(1);
    expect(screen.queryByText(t('issues.mark'))).toBeNull();
  });

  it('keeps the note when writing it fails', async () => {
    const { store } = await validatedTwice();
    const user = userEvent.setup();
    renderApp(store, 'reception');
    const detail = await openDetail(user);
    await user.click(await detail.findByRole('button', { name: t('issues.settle') }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'Vu');
    const held = holdWrites(store);
    await user.click(dialog.getByRole('button', { name: t('issues.settle') }));
    await held.fail();
    expect(dialog.getByRole('textbox')).toHaveValue('Vu');
    expect(dialog.getByRole('button', { name: t('common.cancel') })).toBeEnabled();
    expect(dialog.getByRole('button', { name: t('issues.settle') })).toBeEnabled();
    expect(dialog.getByText(t('error.unknown'))).toBeInTheDocument();
  });

  it('warns on an open delivery, with nothing to close: the wrong version is removed', async () => {
    const store = makeStore();
    const kilo = seedKilo(store);
    const { supplier } = await seedCatalogue(kilo);
    const d = await kilo.openDelivery({
      supplierId: supplier.id,
      number: 'BL-3',
      date: '2027-03-01',
    });
    await addLine(kilo, d.id, 'L1');
    const [line] = (await kilo.state()).activeLines(d.id);
    const { other, kilo: away } = await phone(store);
    await away.updateDraftLine(d.id, line!.id, { lotNumber: 'L2' });
    await kilo.updateDraftLine(d.id, line!.id, { lotNumber: 'L3' });
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await sync(other, store);
    await user.click(
      (await screen.findAllByRole('button', { name: t('receiving.list.resume') }, wait))[0]!,
    );
    const issues = within(await screen.findByTestId('delivery-issues', {}, wait));
    expect(issues.getByText(t('issues.line_changed_twice.title'))).toBeInTheDocument();
    expect(issues.getByText(/Supprimez la mauvaise version/)).toBeInTheDocument();
    expect(issues.queryByRole('button', { name: t('issues.settle') })).toBeNull();
  });

  it('lists the cases at the top of Gestion, with a link to the delivery', async () => {
    const { store, deliveryId } = await validatedTwice();
    const user = userEvent.setup();
    renderApp(store, 'management');
    const summary = within(await screen.findByTestId('issue-summary', {}, wait));
    await user.click(
      summary.getByRole('button', {
        name: t('issues.summary.openDelivery', { number: 'BL-2' }),
      }),
    );
    expect(window.location.hash).toBe(`#/reception/delivery/${deliveryId}`);
    const detail = within(await screen.findByRole('dialog', {}, wait));
    expect(detail.getByText(t('issues.validated_twice.title'))).toBeInTheDocument();
  });

  it('shows nothing on the sale screen', async () => {
    const { store } = await validatedTwice();
    renderApp(store, 'sale');
    await screen.findByRole('navigation', {}, wait);
    await act(() => new Promise((r) => setTimeout(r, 100)));
    expect(screen.queryByText(t('issues.validated_twice.title'))).toBeNull();
    expect(screen.queryByTestId('issue-summary')).toBeNull();
  });
});

describe('opening stock entered on two devices', () => {
  async function conflict() {
    const store = makeStore();
    const kilo = createKilo({ store, clock: CLOCK, actor: MANAGER.id, role: 'manager' });
    await seedCatalogue(kilo);
    const [product] = [...(await kilo.state()).products.values()];
    const { other } = await phone(store);
    const away = createKilo({ store: other, clock: CLOCK, actor: MANAGER.id, role: 'manager' });
    for (const [k, lot] of [
      [kilo, 'A'],
      [away, 'B'],
    ] as const)
      await k.recordOpeningStock({
        productId: product!.id,
        source: 'geskopro',
        lots: [{ quantity: 3000, lotNumber: lot, expiry: '2027-08-18', expiryKind: 'DLC' }],
      });
    await store.importRemote(await other.all());
    return { store, name: product!.name };
  }

  it('is in the summary and on the import hub for the manager, and can be closed', async () => {
    const { store, name } = await conflict();
    const user = userEvent.setup();
    renderApp(store, 'management', undefined, MANAGER);
    const summary = within(await screen.findByTestId('issue-summary', {}, wait));
    await user.click(
      summary.getByRole('button', { name: t('issues.summary.openStock', { product: name }) }),
    );
    const list = within(await screen.findByTestId('opening-conflicts', {}, wait));
    await user.click(list.getByRole('button', { name: t('issues.settle') }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'Compté');
    await user.click(dialog.getByRole('button', { name: t('issues.settle') }));
    await waitFor(() => expect(screen.queryByTestId('opening-conflicts')).toBeNull());
    expect(await seedKilo(store).queries.openingConflicts()).toHaveLength(0);
  });
});

describe('device names', () => {
  it('says which device without its technical id', () => {
    expect(deviceName('till', 'till')).toBe(t('issues.device.here'));
    expect(deviceName('mobile-ab12', 'till')).toBe(t('issues.device.phone', { ref: 'ab12' }));
    expect(deviceName('9f3c-77aa', 'till')).toBe(t('issues.device.other', { ref: '77aa' }));
    expect(deviceName('', 'till')).toBe(t('issues.device.unknown'));
  });
});
