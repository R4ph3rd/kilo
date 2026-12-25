import type { Order, TicketDraft, TillDraft } from '@kilo/core';
import { describe, expect, it } from 'vitest';
import { orderLine } from '../../test/orders';
import {
  bySlot,
  collectedOrderId,
  gramsLabel,
  pendingWeigh,
  pickupDraft,
  referencedOrderId,
  slotLabel,
  withoutOrder,
  telHref,
} from './model';

const till: TillDraft = {
  orderId: 'o1',
  orderNumber: 'K-1',
  skippedLineIndexes: [],
  lines: [
    {
      kind: 'unit',
      lineIndex: 0,
      productId: 'len',
      label: 'Lentilles',
      vatBps: 550,
      quantityMilli: 2000,
      unitPriceMicros: 2_000_000,
      priceSnapshotId: 's2',
      priceOverride: false,
      orderPrice: { orderId: 'o1', unitPriceTtcMicros: 2_000_000, snapshotId: 's2' },
    },
    {
      kind: 'weight',
      toWeigh: true,
      lineIndex: 1,
      productId: 'tom',
      label: 'Tomates',
      vatBps: 550,
      requestedGrams: 500,
      unitPriceMicros: 4_000_000,
      priceSnapshotId: 's1',
      priceOverride: false,
    },
  ],
};

describe('pickup of an order', () => {
  it('prefills piece lines and leaves weighed lines « à peser » (invariant 4)', () => {
    const d = pickupDraft(till);
    expect(d.lines).toEqual([
      {
        kind: 'unit',
        productId: 'len',
        quantityMilli: 2000,
        snapshotId: 's2',
        orderPrice: { orderId: 'o1', unitPriceTtcMicros: 2_000_000, snapshotId: 's2' },
      },
    ]);
    expect(pendingWeigh(d).map((w) => w.productId)).toEqual(['tom']);
    const weighed = {
      ...d,
      lines: [...d.lines, { kind: 'weight' as const, productId: 'tom', grossGrams: 512 }],
    };
    expect(pendingWeigh(weighed)).toEqual([]);
    // A cancelled weighed line is to weigh again.
    expect(pendingWeigh({ ...weighed, cancelledLineIndexes: [1] })).toHaveLength(1);
    expect(pendingWeigh({ ...d, order: { ...d.order!, skipped: ['tom'] } })).toEqual([]);
  });

  it('drops the order prices and pins of a ticket whose order is gone', () => {
    const d = pickupDraft(till);
    expect(referencedOrderId(d)).toBe('o1');
    expect(referencedOrderId({ lines: d.lines })).toBe('o1');
    const free = withoutOrder(d);
    expect(free.order).toBeUndefined();
    expect(free.lines).toEqual([{ kind: 'unit', productId: 'len', quantityMilli: 2000 }]);
    expect(referencedOrderId(free)).toBeNull();
  });

  it('collects the order only when the ticket sold one of its products', () => {
    const d = pickupDraft(till);
    expect(collectedOrderId(d)).toBe('o1');
    expect(collectedOrderId({ ...d, cancelledLineIndexes: [0] })).toBeNull();
    // A recovered ticket has no context but keeps the order price reference.
    expect(collectedOrderId({ lines: d.lines })).toBe('o1');
    expect(collectedOrderId({ lines: [] })).toBeNull();
  });
});

describe('queue helpers', () => {
  it('sorts by slot then number', () => {
    const o = (number: string, start: string): Order =>
      ({ number, slot: { start, end: start } }) as Order;
    const list = [
      o('K-10', '2026-01-05T11:00:00.000Z'),
      o('K-9', '2026-01-05T11:00:00.000Z'),
      o('K-2', '2026-01-05T10:00:00.000Z'),
    ];
    expect(list.sort(bySlot).map((x) => x.number)).toEqual(['K-2', 'K-9', 'K-10']);
  });

  it('labels slots in Paris time', () => {
    const now = '2026-01-05T09:00:00.000Z';
    expect(slotLabel('2026-01-05T09:30:00.000Z', now)).toBe('Aujourd’hui 10:30');
    expect(slotLabel('2026-01-06T09:30:00.000Z', now)).toBe('Demain 10:30');
    expect(slotLabel('2026-01-08T09:30:00.000Z', now)).toBe('jeu. 08/01 10:30');
    // 23:30 UTC is already the next Paris day.
    expect(slotLabel('2026-01-05T23:30:00.000Z', now)).toBe('Demain 00:30');
  });

  it('formats requested weights and phone links', () => {
    expect(gramsLabel(500)).toBe('500 g');
    expect(gramsLabel(1500)).toBe('1,5 kg');
    expect(gramsLabel(2000)).toBe('2 kg');
    expect(telHref('06 12-34.56')).toBe('tel:06123456');
    expect(orderLine('p', 'unit', 1000, 1, 'x').priceSnapshot.id).toBe('web-p');
  });
});

describe('order price on scanned labels', () => {
  const orderPrice = { orderId: 'o1', unitPriceTtcMicros: 4_000_000, snapshotId: 'web' };
  const draft: TicketDraft = {
    lines: [
      { kind: 'label_weight', productId: 'a', grams: 512, snapshotId: 'web', orderPrice },
      { kind: 'label_price', productId: 'b', amountMicros: 2_560_000, orderPrice },
    ],
  };

  it('a ticket with only labels still refers to and collects the order', () => {
    expect(referencedOrderId(draft)).toBe('o1');
    expect(collectedOrderId(draft)).toBe('o1');
  });

  it('dropping the order removes its price and pin from label lines', () => {
    expect(withoutOrder(draft).lines).toEqual([
      { kind: 'label_weight', productId: 'a', grams: 512 },
      { kind: 'label_price', productId: 'b', amountMicros: 2_560_000 },
    ]);
  });
});
