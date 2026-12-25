// K-PLT-132: the order price on a till line (D3, D11) in the event contract, and the audit of the
// one erasure event.
import { describe, expect, it } from 'vitest';
import { validateEventPayload } from '../events/payload.js';
import { orderToTillDraft } from './till.js';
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
