// K-PLT-132: click and collect on the till: order commands, queries, sync tolerance, and the
// golden pricing of a ticket made from an order (D3, D11, invariants 3, 4 and 6).
import { describe, expect, it } from 'vitest';
import {
  GENESIS_HASH,
  hashEvent,
  reduceOrders,
  WebCryptoSigner,
  type EventDraft,
  type KiloEvent,
  type OrderLine,
  type OrderPriceRef,
  type TicketDraft,
  type UnhashedEvent,
} from '@kilo/core';
import { MemoryDraftStore } from '../drafts.js';
import { KiloError } from './errors.js';
import { KiloState } from './state.js';
import { catalogueEvents, makePos } from './test-util.js';

const NOW = '2026-03-10T12:00:00.000Z';
const PAST = '2026-03-01T00:00:00.000Z';

const code = async (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: unknown) => (e instanceof KiloError ? e.code : String(e)),
  );

const line = (
  productId: string,
  kind: 'unit' | 'weight',
  quantity: number,
  snapshot: [id: string, unit: number, list: number],
): OrderLine => ({
  productId,
  kind,
  quantity,
  priceSnapshot: {
    id: snapshot[0],
    unitPriceTtcMicros: snapshot[1],
    listPriceTtcMicros: snapshot[2],
    vatBps: 550,
    label: productId,
  },
});

/** A server-written `order.placed`, as sync delivers it. */
async function placed(orderId: string, lines: OrderLine[]): Promise<KiloEvent> {
  const e = {
    id: `srv-${orderId}`,
    storeId: 'S',
    deviceId: 'kilo-server',
    seq: 1,
    at: '2026-03-10T08:00:00.000Z',
    actor: 'system',
    type: 'order.placed',
    payload: {
      orderId,
      number: 'K-4821',
      customerId: 'c1',
      slot: { start: '2026-03-10T16:00:00.000Z', end: '2026-03-10T16:30:00.000Z' },
      lines,
      estimatedTotalMicros: 5_600_000,
    },
  } as UnhashedEvent;
  const hash = await hashEvent(GENESIS_HASH, e);
  return { ...e, prevHash: GENESIS_HASH, hash } as KiloEvent;
}

/** Current prices: tomatoes 5.00/kg (raised since ordering), lentils 2.00 (promo frozen 1.80). */
async function setup(role: 'manager' | 'cashier' | 'receiver' = 'manager') {
  const signer = await WebCryptoSigner.generate();
  const p = makePos({ role, start: NOW, signer });
  await p.store.appendMany(
    catalogueEvents({
      products: [
        { id: 'tom', kind: 'produce', unit: 'kg', vatBps: 550 },
        { id: 'len', kind: 'packaged', unit: 'piece', vatBps: 550 },
      ],
      lots: [
        { id: 'l1', productId: 'tom', expiry: '2026-03-20', receivedAt: PAST, qty: 9000 },
        { id: 'l2', productId: 'len', expiry: '2026-09-01', receivedAt: PAST, qty: 9000 },
      ],
      prices: [
        { id: 's1', productId: 'tom', unitPriceMicros: 4_000_000, from: PAST },
        { id: 's1b', productId: 'tom', unitPriceMicros: 5_000_000, from: '2026-03-09T00:00:00Z' },
        { id: 's2', productId: 'len', unitPriceMicros: 2_000_000, from: PAST },
      ],
    }),
  );
  await p.store.importRemote([
    await placed('o1', [
      line('tom', 'weight', 500, ['s1', 4_000_000, 4_000_000]),
      line('len', 'unit', 2000, ['s2', 1_800_000, 2_000_000]),
    ]),
  ]);
  return p;
}

const TOM: OrderPriceRef = { orderId: 'o1', unitPriceTtcMicros: 4_000_000, snapshotId: 's1' };
const LEN: OrderPriceRef = { orderId: 'o1', unitPriceTtcMicros: 1_800_000, snapshotId: 's2' };

const ticket = (tom = TOM, len = LEN, pieces = 2000): TicketDraft => ({
  lines: [
    { kind: 'weight', productId: 'tom', grossGrams: 512, orderPrice: tom },
    { kind: 'unit', productId: 'len', quantityMilli: pieces, orderPrice: len },
  ],
  payments: [{ method: 'card', amountMicros: 5_650_000 }],
});

async function ready(role: 'manager' | 'cashier' = 'manager') {
  const p = await setup(role);
  await p.kilo.acceptOrder('o1');
  await p.kilo.markOrderReady('o1');
  return p;
}

describe('order commands and queries', () => {
  it('walks the life cycle, writes nothing twice and refuses bad transitions', async () => {
    const { kilo, store } = await setup('cashier');
    expect((await kilo.queries.orders({ status: 'placed' })).map((o) => o.id)).toEqual(['o1']);
    expect(await kilo.queries.order('nope')).toBeNull();
    expect(await code(kilo.markOrderReady('o1'))).toBe('order_state');
    expect(await code(kilo.markLineUnavailable('o1', 0))).toBe('order_state');
    expect((await kilo.acceptOrder('o1')).status).toBe('accepted');
    expect(await code(kilo.markLineUnavailable('o1', 7))).toBe('invalid_input');
    expect((await kilo.markLineUnavailable('o1', 0)).unavailableLineIndexes).toEqual([0]);
    const count = (await store.all()).length;
    await kilo.acceptOrder('o1');
    await kilo.markLineUnavailable('o1', 0);
    expect((await store.all()).length).toBe(count);
    await kilo.markOrderReady('o1');
    expect(await code(kilo.collectOrder('o1', 'no-ticket'))).toBe('not_found');
    expect((await kilo.cancelOrder('o1', 'not_collected')).status).toBe('cancelled');
    expect(await code(kilo.acceptOrder('o1'))).toBe('order_state');
    expect(await code(kilo.acceptOrder('nope'))).toBe('not_found');
  });

  it('checks roles; settings are manager only', async () => {
    const receiver = await setup('receiver');
    expect(await code(receiver.kilo.acceptOrder('o1'))).toBe('forbidden');
    const settings = await receiver.kilo.queries.orderSettings();
    expect(settings.enabled).toBe(false);
    const cashier = await setup('cashier');
    expect(await code(cashier.kilo.saveOrderSettings(settings))).toBe('forbidden');
    const { kilo, store } = await setup();
    expect(await code(kilo.saveOrderSettings({ ...settings, slotMinutes: 1 }))).toBe(
      'invalid_input',
    );
    const on = { ...settings, enabled: true, openingHours: { '0': ['09:00', '18:00'] as const } };
    await kilo.saveOrderSettings(on as never);
    const count = (await store.all()).length;
    await kilo.saveOrderSettings(on as never);
    expect((await store.all()).length).toBe(count);
    expect(await kilo.queries.orderSettings()).toEqual(on);
  });

  it('projects the same whatever the arrival order and repetitions', async () => {
    const { kilo, store } = await ready();
    const events = await store.all();
    const shuffled = [...events, ...events].reverse();
    expect(reduceOrders(shuffled)).toEqual(await kilo.queries.orders());
    expect((KiloState.rebuild(events).toJSON() as { orders: unknown }).orders).toEqual(
      await kilo.queries.orders(),
    );
  });
});

describe('golden: the ticket of an order (D3, D11)', () => {
  it('charges the frozen prices that are lower, on the real weight', async () => {
    const { kilo } = await ready();
    const draft = (await kilo.queries.orderTillDraft('o1'))!;
    expect(draft.lines.map((l) => l.orderPrice)).toEqual([TOM, LEN]);
    const { sale, events } = await kilo.completeSale(ticket());
    // 512 g at 4.00 EUR/kg = 2.048, half up 2.05 ; 2 x 1.80 = 3.60.
    expect(sale.lines.map((l) => [l.unitPriceMicros, l.totalMicros, l.priceSnapshotId])).toEqual([
      [4_000_000, 2_050_000, 's1'],
      [1_800_000, 3_600_000, 's2'],
    ]);
    expect(sale.lines.map((l) => l.orderPrice)).toEqual([TOM, LEN]);
    expect(sale.lines[0]).toMatchObject({ grossGrams: 512, quantity: 512 });
    expect(sale.totalMicros).toBe(5_650_000);
    expect(sale.vat).toEqual([
      { vatBps: 550, baseHtMicros: 5_355_450, vatMicros: 294_550, ttcMicros: 5_650_000 },
    ]);
    // FEFO moves as for any sale.
    expect(events.filter((e) => e.type === 'stock.moved')).toHaveLength(2);
    const done = await kilo.collectOrder('o1', sale.id);
    expect(done).toMatchObject({ status: 'collected', ticketId: sale.id });
    expect((await kilo.collectOrder('o1', sale.id)).status).toBe('collected');
    expect(await kilo.auditChain()).toMatchObject({ ok: true });
  });

  it('charges the current price when the order price is not lower, and records nothing', async () => {
    // A price drop after ordering: lentils now 1.50, under the frozen 1.80.
    const { store } = await ready();
    await store.appendMany(
      catalogueEvents({
        products: [],
        lots: [],
        prices: [{ id: 's3', productId: 'len', unitPriceMicros: 1_500_000, from: NOW }],
      }),
    );
    const cheap = makePos({ start: NOW, store });
    const { sale } = await cheap.kilo.completeSale({
      lines: [{ kind: 'unit', productId: 'len', quantityMilli: 1000, orderPrice: LEN }],
      payments: [{ method: 'card', amountMicros: 1_500_000 }],
    });
    expect(sale.lines[0]).toMatchObject({ unitPriceMicros: 1_500_000, priceSnapshotId: 's3' });
    expect(sale.lines[0]!.orderPrice).toBeUndefined();
  });

  it.each([
    ['an unknown order', ticket({ ...TOM, orderId: 'zz' })],
    ['a price the order did not freeze', ticket(TOM, { ...LEN, unitPriceTtcMicros: 100 })],
    ['another snapshot', ticket(TOM, { ...LEN, snapshotId: 's1' })],
    ['more pieces than ordered', ticket(TOM, LEN, 3000)],
    ['a malformed reference', ticket({ ...TOM, unitPriceTtcMicros: 1.5 })],
    [
      'a second weighed line',
      { ...ticket(), lines: [...ticket().lines, ticket().lines[0]!] } as TicketDraft,
    ],
    [
      'a product outside the order',
      {
        lines: [{ kind: 'unit', productId: 'tom', quantityMilli: 1000, orderPrice: TOM }],
        payments: [],
      } as TicketDraft,
    ],
  ])('refuses %s', async (_name, draft) => {
    const { kilo } = await ready();
    expect(await code(kilo.completeSale(draft))).toBe('order_price_invalid');
  });

  it('refuses before the order is ready, and a second ticket at the order price', async () => {
    const early = await setup();
    expect(await code(early.kilo.completeSale(ticket()))).toBe('order_price_invalid');
    const { kilo } = await ready();
    await kilo.completeSale(ticket());
    expect(await code(kilo.completeSale(ticket()))).toBe('order_price_invalid');
  });

  const card = (amountMicros: number) => [{ method: 'card' as const, amountMicros }];
  const weightLabel = (grams: number, orderPrice = TOM): TicketDraft['lines'][number] => ({
    kind: 'label_weight',
    productId: 'tom',
    grams,
    snapshotId: 's1b',
    orderPrice,
  });
  const priceLabel = (amountMicros: number, ean13?: string): TicketDraft['lines'][number] => ({
    kind: 'label_price',
    productId: 'tom',
    amountMicros,
    ...(ean13 ? { ean13 } : {}),
    orderPrice: TOM,
  });

  it('golden: a weight label of an ordered line is charged at the order price (D12)', async () => {
    const { kilo } = await ready();
    const { sale } = await kilo.completeSale({
      lines: [
        weightLabel(512),
        { kind: 'unit', productId: 'len', quantityMilli: 2000, orderPrice: LEN },
      ],
      payments: card(5_650_000),
    });
    expect(sale.lines[0]).toMatchObject({
      kind: 'label_weight',
      grossGrams: 512,
      quantity: 512,
      unitPriceMicros: 4_000_000,
      priceSnapshotId: 's1',
      totalMicros: 2_050_000,
      orderPrice: TOM,
    });
    expect(sale.totalMicros).toBe(5_650_000);
    expect(sale.vat).toEqual([
      { vatBps: 550, baseHtMicros: 5_355_450, vatMicros: 294_550, ttcMicros: 5_650_000 },
    ]);
    expect(await kilo.auditChain()).toMatchObject({ ok: true });
  });

  it('golden: a price label derives the weight as usual, then charges the order price', async () => {
    const { kilo } = await ready();
    // 2.56 EUR at the current 5.00/kg is 512 g; 512 g at 4.00/kg is 2.05.
    const { sale } = await kilo.completeSale({
      lines: [priceLabel(2_560_000)],
      payments: card(2_050_000),
    });
    expect(sale.lines[0]).toMatchObject({
      kind: 'label_weight',
      quantity: 512,
      quantityDerived: true,
      labelAmountMicros: 2_560_000,
      unitPriceMicros: 4_000_000,
      totalMicros: 2_050_000,
      orderPrice: TOM,
    });
    expect(sale.lines[0]).not.toHaveProperty('grossGrams');
    expect(sale.lines[0]).not.toHaveProperty('labelPriceOutdated');
    expect(sale.totalMicros).toBe(2_050_000);
  });

  it('golden: a price label found in the print records uses its printed weight', async () => {
    const { kilo, store } = await ready();
    const ean13 = '2100001002501';
    await store.appendMany([
      {
        type: 'label.queued',
        actor: 'u1',
        payload: {
          job: {
            id: 'j1',
            templateId: 'weighed',
            productId: 'tom',
            priceSnapshotId: 's1b',
            status: 'queued',
          },
        },
      },
      {
        type: 'label.printed',
        actor: 'u1',
        payload: {
          jobId: 'j1',
          document: {
            kind: 'weighed',
            priceSnapshotId: 's1b',
            productId: 'tom',
            lotId: null,
            name: 'tom',
            origin: null,
            allergens: [],
            ingredients: null,
            unitPriceMicros: 5_000_000,
            unit: 'kg',
            netGrams: 500,
            priceToPayMicros: 2_500_000,
            expiry: null,
            lotNumber: null,
            ean13,
            binQr: null,
          },
        },
      },
    ] as EventDraft[]);
    const { sale } = await kilo.completeSale({
      lines: [priceLabel(2_500_000, ean13)],
      payments: card(2_000_000),
    });
    expect(sale.lines[0]).toMatchObject({
      kind: 'label_weight',
      grossGrams: 500,
      totalMicros: 2_000_000,
      ean13,
      orderPrice: TOM,
    });
    expect(sale.lines[0]).not.toHaveProperty('quantityDerived');
    expect(sale.lines[0]).not.toHaveProperty('labelPriceOutdated');
  });

  it('charges a label as usual when the order price is not lower', async () => {
    const { store } = await ready();
    await store.appendMany(
      catalogueEvents({
        products: [],
        lots: [],
        prices: [{ id: 's3', productId: 'tom', unitPriceMicros: 3_000_000, from: NOW }],
      }),
    );
    const { kilo } = makePos({ start: NOW, store });
    const { sale } = await kilo.completeSale({
      lines: [priceLabel(1_500_000)],
      payments: card(1_500_000),
    });
    expect(sale.lines[0]).toMatchObject({ kind: 'label_price', totalMicros: 1_500_000 });
    expect(sale.lines[0]).not.toHaveProperty('orderPrice');
  });

  it.each([
    ['another price', [weightLabel(512, { ...TOM, unitPriceTtcMicros: 100 })]],
    ['a label after the weighing', [ticket().lines[0]!, weightLabel(512)]],
    ['two labels', [priceLabel(2_560_000), priceLabel(2_560_000)]],
  ])('refuses %s on a label', async (_name, lines) => {
    const { kilo } = await ready();
    expect(await code(kilo.completeSale({ lines, payments: [] }))).toBe('order_price_invalid');
  });

  it('refuses a label before the order is ready, and after it was charged', async () => {
    const draft = { lines: [weightLabel(512)], payments: card(2_050_000) };
    const early = await setup();
    expect(await code(early.kilo.completeSale(draft))).toBe('order_price_invalid');
    const { kilo } = await ready();
    await kilo.completeSale(draft);
    expect(await code(kilo.completeSale(draft))).toBe('order_price_invalid');
  });

  it('recovers label lines with their order price', async () => {
    const { kilo } = await ready();
    const lines = [priceLabel(2_560_000)];
    await kilo.abandonTicket({ id: 't2', lines });
    const back = await kilo.recoverAbandonedTicket('t2');
    expect(back.orderId).toBe('o1');
    expect(back.draft.lines).toEqual(lines);
    const { sale } = await kilo.completeSale({ ...back.draft, payments: card(2_050_000) });
    expect(sale.totalMicros).toBe(2_050_000);
  });

  it('recovers a weight label with its order price', async () => {
    const { kilo } = await ready();
    await kilo.abandonTicket({ id: 't3', lines: [weightLabel(512)] });
    const back = await kilo.recoverAbandonedTicket('t3');
    expect(back.draft.lines[0]).toMatchObject({
      kind: 'label_weight',
      grams: 512,
      orderPrice: TOM,
    });
  });

  it('keeps the order price through abandonment and recovery, even once cancelled', async () => {
    const { kilo } = await ready();
    const drafts = new MemoryDraftStore();
    const abandoned = await kilo.abandonTicket({ ...ticket(), id: 't1' });
    const lines = (abandoned as Extract<KiloEvent, { type: 'sale.abandoned' }>).payload.lines;
    expect(lines.map((l) => l.orderPrice)).toEqual([TOM, LEN]);
    const back = await kilo.recoverAbandonedTicket('t1', drafts);
    expect(back.draft.lines.map((l) => ('orderPrice' in l ? l.orderPrice : null))).toEqual([
      TOM,
      LEN,
    ]);
    // Recording an abandonment never fails, whatever became of the order.
    await kilo.cancelOrder('o1');
    const again = await kilo.abandonTicket({ ...back.draft });
    expect(again?.type).toBe('sale.abandoned');
  });

  const pickup = (): TicketDraft => ({
    id: 't9',
    lines: [{ kind: 'unit', productId: 'len', quantityMilli: 2000, orderPrice: LEN }],
    order: {
      orderId: 'o1',
      number: 'K-4821',
      productIds: ['tom', 'len'],
      weigh: [],
      skipped: ['tom'],
    },
  });

  it('keeps the order link of an interrupted pickup and restores its context', async () => {
    const { kilo } = await ready();
    const drafts = new MemoryDraftStore();
    await drafts.saveOpen(pickup());
    const e = await kilo.recoverOpenTicket(drafts);
    expect(e).toMatchObject({ type: 'sale.abandoned', payload: { orderId: 'o1' } });
    expect(await kilo.queries.recoverableAbandonedTicket()).toMatchObject({
      orderId: 'o1',
      orderNumber: 'K-4821',
    });
    const back = await kilo.recoverAbandonedTicket('t9', drafts);
    expect(back.orderId).toBe('o1');
    // Rebuilt from the order: the weighed line is to weigh again, at its frozen price.
    expect(back.draft.order).toEqual({
      orderId: 'o1',
      number: 'K-4821',
      productIds: ['tom', 'len'],
      weigh: [expect.objectContaining({ productId: 'tom', requestedGrams: 500, orderPrice: TOM })],
      skipped: [],
    });
    expect((await drafts.loadOpen())!.draft.order).toEqual(back.draft.order);
    expect(await kilo.auditChain()).toMatchObject({ ok: true });
  });

  it('takes the link from the order price without a context, and none for a plain ticket', async () => {
    const { kilo } = await ready();
    const bare: TicketDraft = { ...pickup() };
    delete bare.order;
    expect((await kilo.abandonTicket(bare))!.payload).toMatchObject({ orderId: 'o1' });
    const plain = await kilo.abandonTicket({
      lines: [{ kind: 'unit', productId: 'len', quantityMilli: 1000 }],
    });
    expect(plain!.payload).not.toHaveProperty('orderId');
  });

  it('restores no context for an order no longer ready', async () => {
    const { kilo } = await ready();
    await kilo.abandonTicket(pickup());
    await kilo.cancelOrder('o1');
    const back = await kilo.recoverAbandonedTicket('t9');
    expect(back.orderId).toBe('o1');
    expect(back.draft).not.toHaveProperty('order');
  });

  it('writes sample orders on a trial store only, by a manager', async () => {
    const { kilo } = await setup();
    const input = {
      number: 'K-9001',
      slot: { start: '2026-03-10T16:00:00.000Z', end: '2026-03-10T16:30:00.000Z' },
      lines: [line('len', 'unit', 1000, ['s2', 2_000_000, 2_000_000])],
      estimatedTotalMicros: 2_000_000,
    };
    expect(await code(kilo.placeTrialOrder(input))).toBe('forbidden');
    await kilo.setSetting('store.trial', 'pilot:test:1');
    const order = await kilo.placeTrialOrder(input);
    expect(order.id).toMatch(/^trial-/);
    expect(order.customer.customerId).toMatch(/^trial-/);
    expect((await kilo.cancelTrialOrderByCustomer(order.id)).cancelledBy).toBe('customer');
    // never a server order
    expect(await code(kilo.cancelTrialOrderByCustomer('o1'))).toBe('order_state');
    const cashier = await setup('cashier');
    await cashier.kilo.setSetting('store.trial', 'pilot:test:1').catch(() => undefined);
    expect(await code(cashier.kilo.placeTrialOrder(input))).toBe('forbidden');
  });

  it('an old sale event without the field replays unchanged', async () => {
    const { kilo, store } = await setup();
    const { sale } = await kilo.completeSale({
      lines: [{ kind: 'unit', productId: 'len', quantityMilli: 1000 }],
      payments: [{ method: 'card', amountMicros: 2_000_000 }],
    });
    expect(sale.lines[0]).not.toHaveProperty('orderPrice');
    const state = KiloState.rebuild(await store.all());
    expect(state.salesById.get(sale.id)!.sale.totalMicros).toBe(2_000_000);
  });
});
