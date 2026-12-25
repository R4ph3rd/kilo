// K-PLT-140: the order link of an abandoned ticket, the pickup context and the trial order events.
import { describe, expect, it } from 'vitest';
import { validateEventPayload } from '../events/payload.js';
import { pickupContext, type TillDraft } from './till.js';
import { isTrialOrderEvent } from './trial.js';

const abandoned = {
  ticketId: 't1',
  deviceId: 'A',
  businessDay: '2026-03-10',
  cashierId: null,
  lines: [],
  totalMicros: 0,
  reason: 'interrupted',
};

describe('sale.abandoned order link', () => {
  it('is optional: older events stay valid', () => {
    expect(validateEventPayload('sale.abandoned', abandoned)).toBeUndefined();
    expect(validateEventPayload('sale.abandoned', { ...abandoned, orderId: 'o1' })).toBeUndefined();
  });

  it('refuses anything but an opaque id', () => {
    for (const orderId of ['', 'Jean Dupont', 4, 'x'.repeat(65)])
      expect(validateEventPayload('sale.abandoned', { ...abandoned, orderId })).toBeDefined();
  });
});

describe('pickupContext', () => {
  const base = { label: 'L', vatBps: 550, priceSnapshotId: 's1', priceOverride: false };
  const till: TillDraft = {
    orderId: 'o1',
    orderNumber: 'K-4821',
    skippedLineIndexes: [],
    lines: [
      {
        ...base,
        lineIndex: 0,
        productId: 'len',
        unitPriceMicros: 2,
        kind: 'unit',
        quantityMilli: 1000,
      },
      {
        ...base,
        lineIndex: 1,
        productId: 'tom',
        unitPriceMicros: 4,
        kind: 'weight',
        toWeigh: true,
        requestedGrams: 500,
      },
    ],
  };

  it('keeps the weighed lines to weigh and every served product', () => {
    expect(pickupContext(till)).toEqual({
      orderId: 'o1',
      number: 'K-4821',
      productIds: ['len', 'tom'],
      weigh: [
        {
          productId: 'tom',
          label: 'L',
          requestedGrams: 500,
          unitPriceMicros: 4,
          priceSnapshotId: 's1',
        },
      ],
      skipped: [],
    });
  });
});

describe('isTrialOrderEvent', () => {
  const placed = { type: 'order.placed', payload: { orderId: 'trial-1', customerId: 'trial-2' } };
  const cancel = { type: 'order.cancelled', payload: { orderId: 'trial-1', by: 'customer' } };

  it('accepts the two server order events with trial ids', () => {
    expect(isTrialOrderEvent(placed)).toBe(true);
    expect(isTrialOrderEvent(cancel)).toBe(true);
  });

  it('refuses real ids, other types and malformed input', () => {
    for (const e of [
      { ...placed, payload: { orderId: 'o1', customerId: 'trial-2' } },
      { ...placed, payload: { orderId: 'trial-1', customerId: 'c1' } },
      { ...cancel, payload: { orderId: 'o1', by: 'customer' } },
      { type: 'customer.erased', payload: { customerId: 'trial-1' } },
      { type: 'order.placed' },
      null,
      'x',
    ])
      expect(isTrialOrderEvent(e)).toBe(false);
  });
});
