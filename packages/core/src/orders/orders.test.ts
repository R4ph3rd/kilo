import { describe, expect, it } from 'vitest';
import type { EventPayloads, KiloEvent, KiloEventType } from '../events/types.js';
import { validateEventPayload } from '../events/payload.js';
import { emptyStorefrontSource, reduceStorefrontSource } from '../storefront/source.js';
import {
  availableSlots,
  buildOrderingStorefront,
  decodeOrderSettings,
  DEFAULT_ORDER_SETTINGS,
  encodeOrderSettings,
  formatOrderNumber,
  ORDER_SETTINGS_KEY,
  orderStateMachine,
  orderToTillDraft,
  randomOrderNumber,
  reduceOrders,
  validateOrderRequest,
  type OrderLine,
  type OrderSettings,
} from './index.js';

const slot = { start: '2026-12-24T11:00:00.000Z', end: '2026-12-24T11:30:00.000Z' };
const line = (over: Partial<OrderLine> = {}): OrderLine => ({
  productId: 'jam',
  kind: 'unit',
  quantity: 2000,
  priceSnapshot: {
    id: 's1',
    unitPriceTtcMicros: 3_900_000,
    listPriceTtcMicros: 3_900_000,
    vatBps: 550,
    label: 'Confiture',
  },
  ...over,
});
const bulk = line({
  productId: 'lentils',
  kind: 'weight',
  quantity: 500,
  priceSnapshot: {
    id: 's2',
    unitPriceTtcMicros: 4_000_000,
    listPriceTtcMicros: 4_000_000,
    vatBps: 550,
    label: 'Lentilles',
  },
});

type OrderEventType = Extract<KiloEventType, `order.${string}` | `customer.${string}`>;
const PAYLOADS: { [T in OrderEventType]: Required<EventPayloads[T]> } = {
  'order.placed': {
    orderId: 'o1',
    number: 'K-4821',
    customerId: 'c1',
    slot,
    lines: [line(), bulk],
    estimatedTotalMicros: 9_800_000,
  },
  'order.accepted': { orderId: 'o1' },
  'order.line_unavailable': { orderId: 'o1', lineIndex: 0 },
  'order.ready': { orderId: 'o1' },
  'order.collected': { orderId: 'o1', ticketId: 't1' },
  'order.cancelled': { orderId: 'o1', by: 'customer', reason: 'customer_request' },
  'customer.registered': { customerId: 'c1' },
  'customer.erased': { customerId: 'c1' },
};

const PERSONAL =
  /^(name|first_?name|last_?name|phone|tel|e_?mail|password|pass(word)?_?hash|address)$/i;

/** Every object inside a value, the value included. */
function objects(value: unknown): Record<string, unknown>[] {
  if (typeof value !== 'object' || value === null) return [];
  const children = Object.values(value).flatMap(objects);
  return Array.isArray(value) ? children : [value as Record<string, unknown>, ...children];
}

describe('order and customer payloads', () => {
  const entries = Object.entries(PAYLOADS);

  it.each(entries)('%s is accepted and has no personal field', (type, payload) => {
    expect(validateEventPayload(type, payload)).toBeUndefined();
    for (const o of objects(payload))
      for (const key of Object.keys(o)) expect(key).not.toMatch(PERSONAL);
  });

  it.each(entries)('%s rejects a personal field at any depth', (type, payload) => {
    const count = objects(payload).length;
    for (let i = 0; i < count; i++)
      for (const key of ['name', 'phone', 'email', 'password']) {
        const copy = structuredClone(payload);
        objects(copy)[i]![key] = 'x';
        expect(validateEventPayload(type, copy)).toContain(`${key}: unknown field`);
      }
  });

  it('refuses a contact detail in an id', () => {
    expect(validateEventPayload('customer.erased', { customerId: 'a@b.fr' })).toBeTruthy();
    expect(validateEventPayload('customer.erased', { customerId: '06 00 00 00 00' })).toBeTruthy();
  });

  it('rejects floats, empty orders and unknown reasons', () => {
    const placed = PAYLOADS['order.placed'];
    expect(validateEventPayload('order.placed', { ...placed, lines: [] })).toBeTruthy();
    expect(
      validateEventPayload('order.placed', { ...placed, estimatedTotalMicros: 1.5 }),
    ).toBeTruthy();
    expect(
      validateEventPayload('order.cancelled', { orderId: 'o1', by: 'store', reason: 'free text' }),
    ).toBeTruthy();
  });
});

let n = 0;
const event = <T extends KiloEventType>(
  type: T,
  payload: EventPayloads[T],
  at: string,
  id = `e${++n}`,
) => ({ id, type, payload, at }) as unknown as KiloEvent;

describe('reduceOrders', () => {
  const placed = event('order.placed', PAYLOADS['order.placed'], '2026-12-24T09:00:00.000Z');
  const accepted = event('order.accepted', { orderId: 'o1' }, '2026-12-24T09:05:00.000Z');
  const out = event(
    'order.line_unavailable',
    { orderId: 'o1', lineIndex: 0 },
    '2026-12-24T09:06:00.000Z',
  );
  const ready = event('order.ready', { orderId: 'o1' }, '2026-12-24T09:30:00.000Z');
  const collected = event(
    'order.collected',
    { orderId: 'o1', ticketId: 't1' },
    '2026-12-24T11:05:00.000Z',
  );
  const all = [placed, accepted, out, ready, collected];

  it('is the same for reordered and duplicated events', () => {
    const expected = reduceOrders(all);
    expect(expected[0]).toMatchObject({
      status: 'collected',
      ticketId: 't1',
      unavailableLineIndexes: [0],
      availableTotalMicros: 2_000_000,
    });
    expect(reduceOrders([...all].reverse())).toEqual(expected);
    expect(reduceOrders([out, collected, ...all, accepted, placed])).toEqual(expected);
  });

  it('waits for a delayed order.placed', () => {
    expect(reduceOrders([accepted, ready])).toEqual([]);
    expect(reduceOrders([accepted, ready, placed])[0]?.status).toBe('ready');
  });

  it('settles a cancel concurrent with an acceptance', () => {
    const cancel = event(
      'order.cancelled',
      PAYLOADS['order.cancelled'],
      '2026-12-24T09:04:00.000Z',
    );
    expect(reduceOrders([placed, accepted, cancel])[0]).toMatchObject({
      status: 'cancelled',
      cancelledBy: 'customer',
    });
    const done = reduceOrders([cancel, placed, collected])[0]!;
    expect(done.status).toBe('collected');
    expect(done.cancelledAt).toBeUndefined();
  });
});

describe('orderStateMachine', () => {
  it('follows the life cycle', () => {
    expect(orderStateMachine('placed', 'accept')).toEqual({ ok: true, value: 'accepted' });
    expect(orderStateMachine('accepted', 'ready')).toEqual({ ok: true, value: 'ready' });
    expect(orderStateMachine('ready', 'collect')).toEqual({ ok: true, value: 'collected' });
    expect(orderStateMachine('placed', 'cancel', 'customer').ok).toBe(true);
    expect(orderStateMachine('accepted', 'cancel', 'customer').ok).toBe(false);
    expect(orderStateMachine('ready', 'cancel', 'store').ok).toBe(true);
    expect(orderStateMachine('collected', 'cancel').ok).toBe(false);
    expect(orderStateMachine('placed', 'collect').ok).toBe(false);
    expect(orderStateMachine('ready', 'line_unavailable').ok).toBe(false);
  });
});

describe('orderToTillDraft', () => {
  const order = reduceOrders([
    event(
      'order.placed',
      { ...PAYLOADS['order.placed'], lines: [line(), bulk, line({ productId: 'gone' })] },
      '2026-12-24T09:00:00.000Z',
    ),
    event('order.line_unavailable', { orderId: 'o1', lineIndex: 2 }, '2026-12-24T09:01:00.000Z'),
  ])[0]!;

  it('keeps the lower price, skips unavailable lines and never gives a weight', () => {
    const draft = orderToTillDraft(order, {
      jam: { unitPriceMicros: 4_200_000, priceSnapshotId: 'n1', vatBps: 550 },
      lentils: { unitPriceMicros: 3_800_000, priceSnapshotId: 'n2', vatBps: 550 },
    });
    expect(draft.skippedLineIndexes).toEqual([2]);
    expect(draft.lines[0]).toMatchObject({
      kind: 'unit',
      quantityMilli: 2000,
      unitPriceMicros: 3_900_000,
      priceSnapshotId: 's1',
      priceOverride: false,
    });
    expect(draft.lines[1]).toMatchObject({
      kind: 'weight',
      toWeigh: true,
      requestedGrams: 500,
      unitPriceMicros: 3_800_000,
      priceSnapshotId: 'n2',
    });
    expect(draft.lines[1]).not.toHaveProperty('grossGrams');
  });

  it('flags a frozen promo price the snapshot alone cannot give', () => {
    const promo = line();
    promo.priceSnapshot.unitPriceTtcMicros = 3_500_000;
    const draft = orderToTillDraft({ ...order, lines: [promo], unavailableLineIndexes: [] }, {});
    expect(draft.lines[0]).toMatchObject({ unitPriceMicros: 3_500_000, priceOverride: true });
  });
});

describe('order numbers and settings', () => {
  it('formats and draws numbers', () => {
    expect(formatOrderNumber(1)).toBe('K-0001');
    expect(formatOrderNumber(12345)).toBe('K-12345');
    expect(() => formatOrderNumber(0)).toThrow();
    let i = 0;
    expect(
      randomOrderNumber(
        () => i++,
        (x) => x === 'K-1000',
      ),
    ).toBe('K-1001');
    expect(() =>
      randomOrderNumber(
        () => 0,
        () => true,
        3,
      ),
    ).toThrow();
  });

  it('decodes invalid settings as disabled', () => {
    const on: OrderSettings = {
      ...DEFAULT_ORDER_SETTINGS,
      enabled: true,
      openingHours: { '3': ['09:00', '12:00'] },
    };
    expect(decodeOrderSettings(encodeOrderSettings(on))).toEqual(on);
    for (const bad of ['{', '{}', null, encodeOrderSettings({ ...on, slotMinutes: 0 })])
      expect(decodeOrderSettings(bad)).toEqual(DEFAULT_ORDER_SETTINGS);
  });

  it('gives no slot for invalid rules', () => {
    expect(
      availableSlots({ slotMinutes: 0, minPrepMinutes: 0, maxDaysAhead: 1 }, {}, slot.start),
    ).toEqual([]);
  });

  it('refuses a malformed request without throwing', () => {
    const view = buildOrderingStorefront(emptyStorefrontSource(), slot.start);
    const on = { ...view.ordering, enabled: true };
    for (const bad of [null, 1, {}, { lines: [null], slot }, { lines: [], slot }])
      expect(validateOrderRequest(bad, view, slot.start, on).ok).toBe(false);
  });
});

describe('availableSlots on daylight saving days', () => {
  const rules = { slotMinutes: 60, minPrepMinutes: 0, maxDaysAhead: 0 };
  const starts = (now: string) =>
    availableSlots(rules, { '6': ['00:00', '05:00'] }, now).map((s) => s.start.slice(11, 16));

  it('spring: skips no instant and lists none twice', () => {
    expect(starts('2026-03-28T23:00:00.000Z')).toEqual(['23:00', '00:00', '01:00', '02:00']);
  });

  it('fall: lists both instants of the repeated hour', () => {
    expect(starts('2026-10-24T22:00:00.000Z')).toEqual([
      '22:00',
      '23:00',
      '00:00',
      '01:00',
      '02:00',
      '03:00',
    ]);
  });
});

describe('buildOrderingStorefront', () => {
  it('carries VAT, price snapshot and settings from the events, in any order', () => {
    const at = '2026-12-01T00:00:00.000Z';
    const events = [
      event(
        'product.created',
        {
          product: { id: 'jam', name: 'Confiture', category: 'x', saleUnit: 'piece', vatBps: 550 },
        } as never,
        at,
      ),
      event(
        'price.proposed',
        { proposalId: 'p', productId: 'jam', unitPriceMicros: 3_900_000 } as never,
        at,
      ),
      event(
        'price.validated',
        { proposalId: 'p', snapshotId: 's1', productId: 'jam', validFrom: at },
        at,
      ),
      event('storefront.product_set', { settings: { productId: 'jam', published: true } }, at),
      event(
        'settings.changed',
        {
          key: ORDER_SETTINGS_KEY,
          value: encodeOrderSettings({ ...DEFAULT_ORDER_SETTINGS, enabled: true }),
        },
        at,
      ),
    ];
    for (const list of [events, [...events].reverse()]) {
      const source = emptyStorefrontSource();
      for (const e of list) reduceStorefrontSource(source, e);
      const view = buildOrderingStorefront(source, slot.start);
      expect(view.ordering.enabled).toBe(true);
      expect(view.products).toMatchObject([{ id: 'jam', vatBps: 550, priceSnapshotId: 's1' }]);
    }
  });
});
