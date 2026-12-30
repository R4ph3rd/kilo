import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createKilo, MemoryEventStore, type Kilo } from '@kilo/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import {
  burst,
  CLOCK,
  gs1,
  GTIN_A14,
  makeStore,
  renderApp,
  seedCatalogue,
} from '../../test/helpers';
import { readDeliveryIssues } from './model';

/** Review round 2: N1 (only the delivery on screen is checked) and N4 (a link is used once). */

/** Every delivery asked about, by any instance of Kilo; `undefined` is « all of them ». */
const asked = vi.hoisted(() => [] as (string | undefined)[]);
vi.mock('@kilo/db', async (original) => {
  const actual = await original<typeof import('@kilo/db')>();
  return {
    ...actual,
    createKilo: (config: Parameters<typeof actual.createKilo>[0]) => {
      const kilo = actual.createKilo(config);
      // `queries` is a proxy: it is wrapped, assigning to it would do nothing.
      const queries = new Proxy(kilo.queries, {
        get: (target, name) =>
          name === 'deliveryIssues'
            ? (id?: string) => {
                asked.push(id);
                return target.deliveryIssues(id);
              }
            : Reflect.get(target, name),
      });
      return { ...kilo, queries };
    },
  };
});

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
  asked.length = 0;
});

const wait = { timeout: 5000 };

async function addLine(kilo: Kilo, deliveryId: string, lot: string) {
  const [sp] = [...(await kilo.state()).supplierProducts.values()];
  await kilo.addLine(deliveryId, {
    supplierProductId: sp!.id,
    packCount: 1,
    priceMicros: 1_000_000,
    lotNumber: lot,
    expiry: '2027-08-18',
    expiryKind: 'DLC',
  });
}

async function deliveries() {
  const store = makeStore();
  const kilo = createKilo({ store, clock: CLOCK, actor: 'seed' });
  const { supplier } = await seedCatalogue(kilo);
  const open = (number: string) =>
    kilo.openDelivery({ supplierId: supplier.id, number, date: '2027-03-01' });
  const done = await open('BL-FAIT');
  await addLine(kilo, done.id, 'L0');
  expect((await kilo.validateDelivery(done.id)).ok).toBe(true);
  const current = await open('BL-OUVERT');
  await addLine(kilo, current.id, 'L1');
  return { store, kilo, done, current };
}

/** The open delivery, two versions of its line: one written here, one on a phone. */
async function twoVersions() {
  const all = await deliveries();
  const { store, kilo, current } = all;
  const [line] = (await kilo.state()).activeLines(current.id);
  const other = new MemoryEventStore({ storeId: 's', deviceId: 'mobile-ab12' });
  await other.importRemote(await store.all());
  const away = createKilo({ store: other, clock: CLOCK, actor: 'phone' });
  await away.updateDraftLine(current.id, line!.id, { lotNumber: 'L2' });
  await kilo.updateDraftLine(current.id, line!.id, { lotNumber: 'L3' });
  await store.importRemote(await other.all());
  return all;
}

describe('a write on an open delivery (N1)', () => {
  it('asks about that delivery only, from its screen', async () => {
    const { store, current } = await deliveries();
    const user = userEvent.setup();
    renderApp(store, 'reception');
    await user.click(
      (await screen.findAllByRole('button', { name: t('receiving.list.resume') }, wait))[0]!,
    );
    await screen.findByText(t('receiving.step.scan'));
    await act(() => new Promise((r) => setTimeout(r, 100)));
    asked.length = 0;
    burst(gs1(GTIN_A14, '270818', 'LOT42'));
    await waitFor(() => expect(asked.length).toBeGreaterThan(0), wait);
    await act(() => new Promise((r) => setTimeout(r, 200)));
    expect(new Set(asked)).toEqual(new Set([current.id]));
  });

  it('makes the list and the summary look at that delivery only', async () => {
    const { kilo, current } = await deliveries();
    await readDeliveryIssues(kilo);
    asked.length = 0;
    await readDeliveryIssues(kilo);
    expect(asked).toEqual([]);
    await addLine(kilo, current.id, 'L9');
    await readDeliveryIssues(kilo);
    expect(asked).toEqual([current.id]);
  });

  it('still shows a case that appears, and drops one that is settled', async () => {
    const { store, kilo, current } = await deliveries();
    expect(await readDeliveryIssues(kilo)).toHaveLength(0);
    const [line] = (await kilo.state()).activeLines(current.id);
    const other = new MemoryEventStore({ storeId: 's', deviceId: 'mobile-ab12' });
    await other.importRemote(await store.all());
    await createKilo({ store: other, clock: CLOCK, actor: 'phone' }).updateDraftLine(
      current.id,
      line!.id,
      { lotNumber: 'L2' },
    );
    await kilo.updateDraftLine(current.id, line!.id, { lotNumber: 'L3' });
    await store.importRemote(await other.all());
    const found = await readDeliveryIssues(kilo);
    expect(found.map((i) => i.code)).toEqual(['line_changed_twice']);
    const manager = createKilo({ store, clock: CLOCK, actor: 'm', role: 'manager' });
    await manager.closeIssue({ issueId: found[0]!.issueId, note: 'vu' });
    expect(await readDeliveryIssues(kilo)).toHaveLength(0);
  });
});

describe('a removed line another device had validated (N3)', () => {
  /** The open delivery seen by this device and by a phone, neither aware of what comes next. */
  async function apart() {
    const { store, kilo, current } = await deliveries();
    const [line] = (await kilo.state()).activeLines(current.id);
    const other = new MemoryEventStore({ storeId: 's', deviceId: 'mobile-ab12' });
    await other.importRemote(await store.all());
    const away = createKilo({ store: other, clock: CLOCK, actor: 'phone' });
    return { store, kilo, other, away, deliveryId: current.id, lineId: line!.id };
  }
  const codes = async (kilo: Kilo) => (await readDeliveryIssues(kilo)).map((i) => i.code);

  it('is listed when the removal arrives after the validation', async () => {
    const { store, kilo, other, away, deliveryId, lineId } = await apart();
    expect((await kilo.validateDelivery(deliveryId)).ok).toBe(true);
    await away.removeLine({ deliveryId, lineId });
    expect(await codes(kilo)).toEqual([]);
    await store.importRemote(await other.all());
    expect(await codes(kilo)).toEqual(['line_removed_but_stocked']);
  });

  it('is listed when the validation arrives after the removal', async () => {
    const { store, kilo, other, away, deliveryId, lineId } = await apart();
    await kilo.removeLine({ deliveryId, lineId });
    expect((await away.validateDelivery(deliveryId)).ok).toBe(true);
    expect(await codes(kilo)).toEqual([]);
    await store.importRemote(await other.all());
    expect(await codes(kilo)).toEqual(['line_removed_but_stocked']);
  });
});

describe('a delivery opened from a warning (N4)', () => {
  it('opens nothing by itself on the way back', async () => {
    const { store, current } = await twoVersions();
    const user = userEvent.setup();
    renderApp(store, `reception/delivery/${current.id}` as 'reception');
    await user.click(await screen.findByRole('button', { name: t('receiving.work.back') }, wait));
    await screen.findByRole('button', { name: t('receiving.start.open') });
    await act(() => new Promise((r) => setTimeout(r, 100)));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('never offers « C’est réglé » on a delivery still open', async () => {
    const { store, current } = await twoVersions();
    const user = userEvent.setup();
    renderApp(store, 'reception');
    // The row of an open delivery in the table opens its screen, never its detail.
    await user.click(
      (await screen.findAllByRole('button', { name: t('receiving.list.resume') }, wait))[0]!,
    );
    const issues = within(await screen.findByTestId('delivery-issues', {}, wait));
    expect(issues.queryByRole('button', { name: t('issues.settle') })).toBeNull();
    expect(current.id).toBeTruthy();
  });
});
