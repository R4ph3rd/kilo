import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { t } from '../../i18n';
import { orderLine, placeOrder } from '../../test/orders';
import { CASHIER, makeRig, renderPos, weigh, type Rig } from '../../test/pos';
import { burst, CLOCK, MANAGER } from '../../test/helpers';
import {
  encodeEmbeddedEan13,
  POS_WEIGHED_LAYOUT_KEY,
  WEIGHT_LAYOUT,
  type WeighedLayout,
} from '@kilo/core';
import { pickupDraft } from './model';
import { buildTicketDocument, patternOf } from '../pos/model';
import { storeProfile } from '../pos/receipt';

const URL_OK = 'https://sync.example.test';
const GRANT = { url: URL_OK, storeId: 's', deviceId: 'd', token: 'secret-token' };
const down = (async () => {
  throw new Error('down');
}) as never;

let rig: Rig;
beforeEach(async () => {
  rig = await makeRig();
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

const LATER = '2026-01-05T16:00:00.000Z';
const SOONER = '2026-01-05T11:00:00.000Z';

/** Frozen web price: tomatoes 3,00 EUR/kg (till 4,00), lentils 2,50 EUR (same as the till). */
const order = (id: string, number: string, start = LATER) =>
  placeOrder(rig, {
    id,
    number,
    start,
    lines: [
      orderLine(rig.seed.tomates, 'weight', 500, 3_000_000, 'Tomates grappe'),
      orderLine(rig.seed.lentilles, 'unit', 2000, 2_500_000, 'Lentilles vertes 500 g'),
    ],
  });

const card = async (number: string) => within(await screen.findByTestId(`order-${number}`));
const numbers = (column: string) =>
  Array.from(document.querySelectorAll(`[data-column="${column}"] article`), (a) =>
    a.getAttribute('aria-label'),
  );

describe('Commandes: queue', () => {
  it('sorts by slot then number, badges the nav, and keeps the order when one arrives', async () => {
    await order('o1', 'K-2000');
    await order('o2', 'K-1000');
    await order('o3', 'K-3000', SOONER);
    renderPos(rig, 'orders');
    await screen.findByTestId('order-K-2000');
    expect(numbers('incoming')).toEqual(['K-3000', 'K-1000', 'K-2000']);
    const nav = within(screen.getByRole('navigation'));
    expect(nav.getByRole('button', { name: /Commandes/ })).toHaveTextContent('3');
    // An earlier slot arriving now goes to the end: the cards under the finger do not move.
    await order('o4', 'K-0001', '2026-01-05T10:00:00.000Z');
    await screen.findByTestId('order-K-0001');
    expect(numbers('incoming')).toEqual(['K-3000', 'K-1000', 'K-2000', 'K-0001']);
    expect((await card('K-0001')).getByText('Nouveau')).toBeInTheDocument();
    expect((await card('K-3000')).queryByText('Nouveau')).toBeNull();
  });

  it('accepts, marks a line unavailable, then ready', async () => {
    await order('o1', 'K-1000');
    renderPos(rig, 'orders', CASHIER);
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Accepter' }));
    await waitFor(() => expect(numbers('preparing')).toEqual(['K-1000']));
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Détail' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(t('orders.contact.offline'))).toBeInTheDocument();
    expect(dialog.getByText('500 g à peser (estimé)')).toBeInTheDocument();
    await userEvent.click(
      within(dialog.getByRole('group', { name: 'Tomates grappe' })).getByRole('switch'),
    );
    await waitFor(async () =>
      expect((await rig.kilo.queries.order('o1'))!.unavailableLineIndexes).toEqual([0]),
    );
    expect(await dialog.findByText('Non servi')).toBeInTheDocument();
    // Append-only: the switch of an unavailable line is locked and says why.
    const locked = dialog.getByRole('group', { name: 'Tomates grappe' });
    expect(within(locked).getByRole('switch')).toBeDisabled();
    expect(locked).toHaveAccessibleDescription(t('orders.detail.unavailableHint'));
    await userEvent.click(dialog.getByRole('button', { name: 'Fermer' }));
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Marquer prête' }));
    await waitFor(() => expect(numbers('ready')).toEqual(['K-1000']));
    // The detail of a ready order has no switch.
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Détail' }));
    expect(within(await screen.findByRole('dialog')).queryByRole('switch')).toBeNull();
  });

  it('cancels with a reason', async () => {
    await order('o1', 'K-1000');
    renderPos(rig, 'orders');
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Annuler' }));
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.selectOptions(dialog.getByLabelText('Motif'), 'out_of_stock');
    await userEvent.click(dialog.getByRole('button', { name: 'Annuler la commande' }));
    await waitFor(async () =>
      expect(await rig.kilo.queries.order('o1')).toMatchObject({
        status: 'cancelled',
        cancelReason: 'out_of_stock',
      }),
    );
    expect(screen.queryByTestId('order-K-1000')).toBeNull();
  });

  it('shows a discreet notice on the till when an order arrives', async () => {
    renderPos(rig, 'sale');
    await screen.findByTestId('ticket-panel');
    await waitFor(() => expect(screen.getByTestId('tile-' + rig.seed.lentilles)).toBeVisible());
    await order('o1', 'K-1000');
    await userEvent.click(
      await screen.findByRole('button', { name: t('orders.notice', { number: 'K-1000' }) }),
    );
    expect(await screen.findByTestId('order-K-1000')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('orders.notice', { number: 'K-1000' }) })).toBe(
      null,
    );
  });
});

/** Answers the contacts and password reset routes; everything else is offline. */
function server(over: Partial<{ reset: number; erased: boolean }> = {}) {
  const fetch = vi.fn(async (url: string) => {
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    if (url.includes('/v1/orders/contacts'))
      return json({
        contacts: [
          {
            orderId: 'o1',
            customerId: 'cust-1',
            displayName: over.erased ? null : 'Client Essai',
            phone: over.erased ? null : '00 00 00 00 01',
            erased: over.erased ?? false,
          },
        ],
      });
    if (url.includes('/password-reset'))
      return json({ temporaryPassword: 'tmp-abc123' }, over.reset ?? 200);
    throw new TypeError('offline');
  });
  vi.stubGlobal('fetch', fetch);
  localStorage.setItem('kilo.sync', JSON.stringify(GRANT));
  window.location.hash = '#/orders';
  render(
    <App
      store={rig.store}
      clock={CLOCK}
      initialUser={MANAGER}
      device={rig.store.deviceId}
      drafts={rig.drafts}
      fetch={down}
    />,
  );
  return fetch;
}

describe('Commandes: customer contact (server only, D1)', () => {
  it('shows the name and call link, stores nothing, and resets the password once', async () => {
    await order('o1', 'K-1000');
    const fetch = server();
    expect(await (await card('K-1000')).findByText('Client Essai')).toBeInTheDocument();
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Détail' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', 'tel:0000000001');
    await userEvent.click(dialog.getByRole('button', { name: t('orders.reset.open') }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('orders.reset.confirm'),
      }),
    );
    expect(await screen.findByLabelText(t('orders.reset.password'))).toHaveValue('tmp-abc123');
    const call = fetch.mock.calls.find(([u]) => String(u).includes('password-reset'))!;
    expect(call[0]).toBe(`${URL_OK}/v1/customers/cust-1/password-reset`);
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByLabelText(t('orders.reset.password'))).toBeNull();
    const log = JSON.stringify(await rig.store.all()) + JSON.stringify({ ...localStorage });
    expect(log).not.toContain('Client Essai');
    expect(log).not.toContain('00 00 00 00 01');
    expect(log).not.toContain('tmp-abc123');
  });

  it('says when the device may not reset, and when the data was erased', async () => {
    await order('o1', 'K-1000');
    server({ reset: 403 });
    await (await card('K-1000')).findByText('Client Essai');
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Détail' }));
    await userEvent.click(await screen.findByRole('button', { name: t('orders.reset.open') }));
    await userEvent.click(screen.getByRole('button', { name: t('orders.reset.confirm') }));
    expect(await screen.findByText(t('orders.reset.err.forbidden'))).toBeInTheDocument();
  });

  it('shows erased data as such, without reset', async () => {
    await order('o1', 'K-1000');
    server({ erased: true });
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Détail' }));
    expect(await screen.findByText(t('orders.contact.erased'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('orders.reset.open') })).toBeNull();
  });
});

async function readyOrder() {
  await order('o1', 'K-1000');
  await rig.kilo.acceptOrder('o1');
  await rig.kilo.markOrderReady('o1');
}

describe('Commandes: pickup at the till', () => {
  it('loads the ticket, requires the weighing, sells at the order price and collects', async () => {
    await readyOrder();
    renderPos(rig, 'orders', CASHIER);
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Encaisser' }));
    const pickup = await screen.findByTestId('pickup-panel');
    expect(pickup).toHaveTextContent('Tomates grappe : 500 g commandés');
    const panel = () => within(screen.getByTestId('ticket-panel'));
    expect(panel().getByText('Lentilles vertes 500 g')).toBeInTheDocument();

    // Not payable before the weighing.
    await userEvent.click(panel().getByRole('button', { name: /Encaisser/ }));
    expect(await screen.findByText(t('orders.pickup.weighFirst'))).toBeInTheDocument();

    await userEvent.click(within(pickup).getByRole('button', { name: 'Peser Tomates grappe' }));
    weigh(rig, 512);
    const scale = await screen.findByTestId('weight-readout');
    await userEvent.click(within(scale).getByRole('button', { name: /Ajouter au ticket/ }));
    await waitFor(() => expect(pickup).toHaveTextContent(t('orders.pickup.done')));
    // 512 g at the frozen 3,00 EUR/kg (below the 4,00 of the till) + 2 x 2,50 = 6,54 EUR.
    expect(panel().getByRole('button', { name: /Encaisser/ })).toHaveTextContent('6,54');
    await userEvent.click(panel().getByRole('button', { name: /Encaisser/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Carte' }));
    await userEvent.click(screen.getByRole('button', { name: /Paiement accepté/ }));
    await waitFor(async () =>
      expect((await rig.kilo.queries.order('o1'))!.status).toBe('collected'),
    );
    const sale = (await rig.store.all()).flatMap((e) =>
      e.type === 'sale.completed' ? [e.payload.sale] : [],
    )[0]!;
    expect(sale.totalMicros).toBe(6_540_000);
    expect((await rig.kilo.queries.order('o1'))!.ticketId).toBe(sale.id);
    expect(sale.lines.every((l) => l.orderPrice === undefined)).toBe(false);
    expect(screen.queryByTestId('pickup-panel')).toBeNull();
  });

  it('refuses while a ticket is open', async () => {
    await readyOrder();
    renderPos(rig, 'sale');
    await userEvent.click(await screen.findByTestId('tile-' + rig.seed.lentilles));
    await waitFor(async () => expect(await rig.drafts.loadOpen()).not.toBeNull());
    await userEvent.click(
      within(screen.getByRole('navigation')).getByRole('button', { name: /Commandes/ }),
    );
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Encaisser' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(t('orders.blocked.open.body'))).toBeInTheDocument();
    expect((await rig.drafts.loadOpen())!.draft).not.toHaveProperty('order');
  });

  it('lets the cashier leave a weighed product out', async () => {
    await readyOrder();
    renderPos(rig, 'orders');
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Encaisser' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ne pas servir Tomates grappe' }));
    expect(await screen.findByText(t('orders.pickup.skipped'))).toBeInTheDocument();
  });
});

describe('Commandes: a label scanned at pickup (D12, D13)', () => {
  const barcode = (value: number, layout?: WeighedLayout): string => {
    const r = encodeEmbeddedEan13({ itemCode: '12345', value, ...(layout ? { layout } : {}) });
    if (!r.ok) throw new Error(r.error);
    return r.value;
  };
  /** Tomatoes frozen at 4,00 EUR/kg, raised to 5,00 at the till before pickup. */
  async function pickupWithLabel(code: string) {
    await placeOrder(rig, {
      id: 'o1',
      number: 'K-1000',
      start: LATER,
      lines: [orderLine(rig.seed.tomates, 'weight', 500, 4_000_000, 'Tomates grappe')],
    });
    await rig.kilo.acceptOrder('o1');
    await rig.kilo.markOrderReady('o1');
    await rig.kilo.setManualPrice(rig.seed.tomates, 5_000_000);
    await rig.kilo.assignItemCode(rig.seed.tomates, '12345');
    renderPos(rig, 'orders');
    await userEvent.click((await card('K-1000')).getByRole('button', { name: 'Encaisser' }));
    await screen.findByTestId('pickup-panel');
    await screen.findByRole('button', { name: 'Peser Tomates grappe' });
    burst(code);
  }
  const panel = () => within(screen.getByTestId('ticket-panel'));
  const pay = async () => {
    await userEvent.click(panel().getByRole('button', { name: /Encaisser/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Carte' }));
    await userEvent.click(screen.getByRole('button', { name: /Paiement accepté/ }));
    await waitFor(async () =>
      expect((await rig.kilo.queries.order('o1'))!.status).toBe('collected'),
    );
    return (await rig.store.all()).flatMap((e) =>
      e.type === 'sale.completed' ? [e.payload.sale] : [],
    )[0]!;
  };

  it('a weight label is the weighing and is charged at the order price', async () => {
    await rig.kilo.setSetting(POS_WEIGHED_LAYOUT_KEY, patternOf('weight'));
    await pickupWithLabel(barcode(512, WEIGHT_LAYOUT));
    await waitFor(() => expect(panel().getByText('Prix commande')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Peser Tomates grappe' })).toBeDisabled();
    expect(panel().getByRole('button', { name: /Encaisser/ })).toHaveTextContent('2,05');
    const sale = await pay();
    expect(sale.lines[0]).toMatchObject({ kind: 'label_weight', totalMicros: 2_050_000 });
    expect(sale.lines[0]!.orderPrice).toMatchObject({ orderId: 'o1' });
  });

  it('a price label gives the weight « d’après l’étiquette », also on the receipt', async () => {
    await pickupWithLabel(barcode(2_560_000));
    await waitFor(() => expect(panel().getByText(/Poids d’après l’étiquette/)).toBeInTheDocument());
    expect(panel().getByRole('button', { name: /Encaisser/ })).toHaveTextContent('2,05');
    const sale = await pay();
    expect(sale.totalMicros).toBe(2_050_000);
    expect(sale.lines[0]!.labelAmountMicros).toBe(2_560_000);
    const doc = buildTicketDocument(
      sale,
      new Map([[rig.seed.tomates, 'Tomates grappe']]),
      storeProfile({}),
      (x) => x,
    );
    expect(doc.lines[0]).toMatchObject({
      label: 'Tomates grappe (d’après l’étiquette)',
      grams: 512,
    });
  });
});

describe('Commandes: recovery of an interrupted pickup', () => {
  /** A pickup left on the till with the tomatoes weighed, as after a crash. */
  async function interrupted() {
    await readyOrder();
    const till = (await rig.kilo.queries.orderTillDraft('o1'))!;
    const draft = pickupDraft(till);
    const weighed = till.lines.find((l) => l.kind === 'weight')!;
    await rig.drafts.saveOpen({
      ...draft,
      lines: [
        ...draft.lines,
        {
          kind: 'weight',
          productId: weighed.productId,
          grossGrams: 512,
          snapshotId: weighed.priceSnapshotId,
          orderPrice: weighed.orderPrice!,
        },
      ],
    });
    renderPos(rig, 'sale', CASHIER);
    return screen.findByTestId('recover-banner');
  }
  const total = () =>
    within(screen.getByTestId('ticket-panel')).getByRole('button', { name: /Encaisser/ });

  it('names the order, restores the pickup panel and collects it', async () => {
    const banner = await interrupted();
    expect(banner).toHaveTextContent('Commande K-1000.');
    await userEvent.click(within(banner).getByRole('button', { name: t('pos.recover.action') }));
    const pickup = await screen.findByTestId('pickup-panel');
    expect(pickup).toHaveTextContent(t('orders.pickup.done'));
    await waitFor(() => expect(total()).toHaveTextContent('6,54'));
    await userEvent.click(total());
    await userEvent.click(await screen.findByRole('button', { name: 'Carte' }));
    await userEvent.click(screen.getByRole('button', { name: /Paiement accepté/ }));
    await waitFor(async () =>
      expect((await rig.kilo.queries.order('o1'))!.status).toBe('collected'),
    );
  });

  it('drops the order prices and warns when the order was cancelled meanwhile', async () => {
    const banner = await interrupted();
    await rig.kilo.cancelOrder('o1', 'customer_request');
    await userEvent.click(within(banner).getByRole('button', { name: t('pos.recover.action') }));
    expect(
      await screen.findByText(t('orders.pickup.dropped', { number: 'K-1000' })),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('pickup-panel')).toBeNull();
    // 0,512 kg at the till's 4,00 (2,05) + 2 x 2,50.
    await waitFor(() => expect(total()).toHaveTextContent('7,05'));
    await userEvent.click(total());
    await userEvent.click(await screen.findByRole('button', { name: 'Carte' }));
    await userEvent.click(screen.getByRole('button', { name: /Paiement accepté/ }));
    await waitFor(async () =>
      expect((await rig.store.all()).some((e) => e.type === 'sale.completed')).toBe(true),
    );
    expect((await rig.kilo.queries.order('o1'))!.status).toBe('cancelled');
  });
});

describe('Gestion > Commandes en ligne', () => {
  it('switches orders on, saves slots and hours, and refuses bad hours', async () => {
    renderPos(rig, 'management/orders');
    const form = within(await screen.findByTestId('order-settings'));
    expect(form.getByTestId('provisional-m93')).toBeInTheDocument();
    expect(form.getByTestId('provisional-m94')).toBeInTheDocument();
    await userEvent.click(form.getByRole('switch', { name: t('orders.settings.enabled') }));
    expect(await form.findByText(t('orders.settings.on'))).toBeInTheDocument();
    expect(form.getByText(t('orders.settings.noHours'))).toBeInTheDocument();

    const slot = form.getByLabelText(t('orders.settings.slotMinutes'));
    await userEvent.clear(slot);
    await userEvent.type(slot, '15');
    await userEvent.click(form.getByRole('checkbox', { name: 'Mardi' }));
    fireEvent.change(form.getByLabelText('Ouverture Mardi'), { target: { value: '18:00' } });
    fireEvent.change(form.getByLabelText('Fermeture Mardi'), { target: { value: '09:00' } });
    await userEvent.click(form.getByRole('button', { name: t('orders.settings.save') }));
    expect(
      await form.findByText(t('orders.settings.err.hours', { day: 'Mardi' })),
    ).toBeInTheDocument();
    fireEvent.change(form.getByLabelText('Fermeture Mardi'), { target: { value: '25:00' } });
    await userEvent.click(form.getByRole('button', { name: t('orders.settings.save') }));
    expect(
      await form.findByText(t('orders.settings.err.time', { day: 'Mardi' })),
    ).toBeInTheDocument();
    fireEvent.change(form.getByLabelText('Fermeture Mardi'), { target: { value: '19:30' } });
    await userEvent.click(form.getByRole('button', { name: t('orders.settings.save') }));
    expect(await form.findByText(t('orders.settings.saved'))).toBeInTheDocument();
    const saved = await rig.kilo.queries.orderSettings();
    expect(saved).toMatchObject({ enabled: true, slotMinutes: 15 });
    expect(saved.openingHours['1']).toEqual(['18:00', '19:30']);
    expect(saved.openingHours['0']).toBeNull();
  });
});
