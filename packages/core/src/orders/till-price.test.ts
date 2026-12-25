// K-PLT-132: the order price on a till line (D3, D11) in the event contract, and the audit of the
// one erasure event.
import { describe, expect, it } from 'vitest';
import { validateEventPayload } from '../events/payload.js';
import {
  orderLabelCharge,
  orderToTillDraft,
  withOrderPrice,
  type PickupWeighLine,
} from './till.js';
import type { Order } from './types.js';

const order: Order = {
  id: 'o1',
  number: 'K-4821',
  customer: { customerId: 'c1' },
  slot: { start: '2026-03-10T10:00:00.000Z', end: '2026-03-10T10:30:00.000Z' },
  lines: [
    {
      productId: 'len',
      kind: 'unit',
      quantity: 2000,
      priceSnapshot: {
        id: 's2',
        unitPriceTtcMicros: 1_800_000,
        listPriceTtcMicros: 2_000_000,
        vatBps: 550,
        label: 'Lentilles',
      },
    },
  ],
  estimatedTotalMicros: 3_600_000,
  availableTotalMicros: 3_600_000,
  status: 'ready',
  unavailableLineIndexes: [],
  placedAt: '2026-03-10T08:00:00.000Z',
};

const current = (unitPriceMicros: number) => ({
  len: { unitPriceMicros, priceSnapshotId: 's9', vatBps: 550 },
});

describe('till draft order price', () => {
  it('is set only when the frozen price is strictly lower than the current one', () => {
    expect(orderToTillDraft(order, current(2_000_000)).lines[0]!.orderPrice).toEqual({
      orderId: 'o1',
      unitPriceTtcMicros: 1_800_000,
      snapshotId: 's2',
    });
    for (const price of [1_800_000, 1_700_000])
      expect(orderToTillDraft(order, current(price)).lines[0]!.orderPrice).toBeUndefined();
  });

  const sale = (orderPrice?: unknown) => ({
    sale: {
      id: 't1',
      at: '2026-03-10T10:00:00.000Z',
      totalMicros: 1_800_000,
      payments: [{ method: 'card', amountMicros: 1_800_000 }],
      lines: [
        {
          id: 'l',
          productId: 'len',
          unit: 'piece',
          quantity: 1000,
          unitPriceMicros: 1_800_000,
          priceSnapshotId: 's2',
          vatBps: 550,
          totalMicros: 1_800_000,
          allocations: [],
          ...(orderPrice === undefined ? {} : { orderPrice }),
        },
      ],
    },
  });

  it('is an optional, closed field of a sale line: old events stay valid', () => {
    const ref = { orderId: 'o1', unitPriceTtcMicros: 1_800_000, snapshotId: 's2' };
    expect(validateEventPayload('sale.completed', sale())).toBeUndefined();
    expect(validateEventPayload('sale.completed', sale(ref))).toBeUndefined();
    for (const bad of [
      { ...ref, unitPriceTtcMicros: 1.5 },
      { ...ref, name: 'x' },
      { orderId: 'o1' },
    ])
      expect(validateEventPayload('sale.completed', sale(bad))).toBeDefined();
  });
});

describe('order price on a scanned label (D12)', () => {
  const orderPrice = { orderId: 'o1', unitPriceTtcMicros: 4_000_000, snapshotId: 's1' };
  const pending: PickupWeighLine[] = [
    {
      productId: 'tom',
      label: 'Tomates',
      requestedGrams: 500,
      unitPriceMicros: 4_000_000,
      priceSnapshotId: 's1',
      orderPrice,
    },
  ];

  it('is put on a weighing or a label of a product still to weigh, never touching the weight', () => {
    expect(withOrderPrice({ kind: 'weight', productId: 'tom', grossGrams: 512 }, pending)).toEqual({
      kind: 'weight',
      productId: 'tom',
      grossGrams: 512,
      snapshotId: 's1',
      orderPrice,
    });
    expect(
      withOrderPrice(
        { kind: 'label_weight', productId: 'tom', grams: 512, snapshotId: 's9' },
        pending,
      ),
    ).toEqual({ kind: 'label_weight', productId: 'tom', grams: 512, snapshotId: 's9', orderPrice });
    expect(
      withOrderPrice({ kind: 'label_price', productId: 'tom', amountMicros: 2_560_000 }, pending),
    ).toMatchObject({ orderPrice });
    const other = { kind: 'label_weight', productId: 'len', grams: 100 } as const;
    expect(withOrderPrice(other, pending)).toBe(other);
    const unit = { kind: 'unit', productId: 'tom', quantityMilli: 1000 } as const;
    expect(withOrderPrice(unit, pending)).toBe(unit);
  });

  it('applies only when lower than the current price per kg', () => {
    expect(orderLabelCharge({ grams: 512 }, 4_000_000, 5_000_000)).toEqual({
      grams: 512,
      derived: false,
    });
    expect(orderLabelCharge({ grams: 512 }, 4_000_000, 4_000_000)).toBeNull();
    expect(orderLabelCharge({ grams: 512 }, 4_000_000, 3_000_000)).toBeNull();
    expect(orderLabelCharge({ amountMicros: 2_560_000 }, 4_000_000, 5_000_000)).toEqual({
      grams: 512,
      derived: true,
    });
  });

  it('never charges a price label more than the amount printed on it', () => {
    // 2.01 at 20.00/kg derives 101 g; at 19.99/kg that would be 2.02.
    expect(orderLabelCharge({ amountMicros: 2_010_000 }, 19_990_000, 20_000_000)).toBeNull();
    for (const amountMicros of [-10_000, 5, 0])
      expect(orderLabelCharge({ amountMicros }, 4_000_000, 5_000_000)).toBeNull();
    expect(orderLabelCharge({ amountMicros: 2_560_000 }, 4_000_000, null)).toBeNull();
  });
});
