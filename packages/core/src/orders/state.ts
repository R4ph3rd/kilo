// Order life cycle (D5) and the event-sourced projection. Order-tolerant and idempotent: the
// result depends on the set of events only, never on their arrival order or repetitions.
import { compareEventStamps, type EventStamp } from '../events/order.js';
import type { EventOf, KiloEvent } from '../events/types.js';
import { err, ok, type Result } from '../pos/result.js';
import { estimateLine } from './pricing.js';
import type { Order, OrderCancelActor, OrderStatus } from './types.js';

export type OrderAction = 'accept' | 'line_unavailable' | 'ready' | 'collect' | 'cancel';

export type TransitionError = 'invalid_transition';

/**
 * Status after `action`, or `invalid_transition`. `by` matters for `cancel` only: the customer
 * may cancel before acceptance, the store until pickup.
 */
export function orderStateMachine(
  status: OrderStatus,
  action: OrderAction,
  by: OrderCancelActor = 'store',
): Result<OrderStatus, TransitionError> {
  switch (action) {
    case 'accept':
      if (status === 'placed') return ok('accepted');
      break;
    case 'line_unavailable':
      if (status === 'accepted') return ok('accepted');
      break;
    case 'ready':
      if (status === 'accepted') return ok('ready');
      break;
    case 'collect':
      if (status === 'ready') return ok('collected');
      break;
    case 'cancel':
      if (status === 'placed' || (by === 'store' && (status === 'accepted' || status === 'ready')))
        return ok('cancelled');
      break;
  }
  return err('invalid_transition');
}

interface OrderFacts {
  placed?: EventOf<'order.placed'>;
  accepted?: EventOf<'order.accepted'>;
  ready?: EventOf<'order.ready'>;
  collected?: EventOf<'order.collected'>;
  cancelled?: EventOf<'order.cancelled'>;
  unavailable: number[];
}

/** Serialisable reducer state: facts per order id. */
export type OrderSource = Record<string, OrderFacts>;

/** The earliest event in event order wins. */
const first = <E extends EventStamp>(cur: E | undefined, next: E): E =>
  !cur || compareEventStamps(next, cur) < 0 ? next : cur;

/** Applies one event (mutates and returns the source). Other event types are ignored. */
export function reduceOrderSource(source: OrderSource, event: KiloEvent): OrderSource {
  const facts = (id: string): OrderFacts => (source[id] ??= { unavailable: [] });
  switch (event.type) {
    case 'order.placed': {
      const f = facts(event.payload.orderId);
      f.placed = first(f.placed, event);
      break;
    }
    case 'order.accepted': {
      const f = facts(event.payload.orderId);
      f.accepted = first(f.accepted, event);
      break;
    }
    case 'order.ready': {
      const f = facts(event.payload.orderId);
      f.ready = first(f.ready, event);
      break;
    }
    case 'order.collected': {
      const f = facts(event.payload.orderId);
      f.collected = first(f.collected, event);
      break;
    }
    case 'order.cancelled': {
      const f = facts(event.payload.orderId);
      f.cancelled = first(f.cancelled, event);
      break;
    }
    case 'order.line_unavailable': {
      const f = facts(event.payload.orderId);
      const i = event.payload.lineIndex;
      if (!f.unavailable.includes(i)) f.unavailable.push(i);
      break;
    }
    default:
      break;
  }
  return source;
}

/**
 * Orders of the source, oldest first. An order whose `order.placed` has not arrived is left out.
 * Concurrent events are settled by rank: collected (the goods left), cancelled, ready, accepted.
 */
export function projectOrders(source: OrderSource): Order[] {
  const orders: Order[] = [];
  for (const f of Object.values(source)) {
    if (!f.placed) continue;
    const p = f.placed.payload;
    const unavailable = f.unavailable.filter((i) => i < p.lines.length).sort((a, b) => a - b);
    let available = 0n;
    p.lines.forEach((line, i) => {
      const amount = estimateLine(line);
      if (!unavailable.includes(i) && amount.ok) available += BigInt(amount.value);
    });
    const status: OrderStatus = f.collected
      ? 'collected'
      : f.cancelled
        ? 'cancelled'
        : f.ready
          ? 'ready'
          : f.accepted
            ? 'accepted'
            : 'placed';
    orders.push({
      id: p.orderId,
      number: p.number,
      customer: { customerId: p.customerId },
      slot: p.slot,
      lines: p.lines,
      estimatedTotalMicros: p.estimatedTotalMicros,
      availableTotalMicros: Number(available),
      status,
      unavailableLineIndexes: unavailable,
      placedAt: f.placed.at,
      ...(f.accepted ? { acceptedAt: f.accepted.at } : {}),
      ...(f.ready ? { readyAt: f.ready.at } : {}),
      ...(f.collected
        ? { collectedAt: f.collected.at, ticketId: f.collected.payload.ticketId }
        : {}),
      ...(f.cancelled && !f.collected
        ? {
            cancelledAt: f.cancelled.at,
            cancelledBy: f.cancelled.payload.by,
            cancelReason: f.cancelled.payload.reason,
          }
        : {}),
    });
  }
  return orders.sort((a, b) =>
    a.placedAt < b.placedAt ? -1 : a.placedAt > b.placedAt ? 1 : a.id < b.id ? -1 : 1,
  );
}

export function reduceOrders(events: Iterable<KiloEvent>): Order[] {
  const source: OrderSource = {};
  for (const e of events) reduceOrderSource(source, e);
  return projectOrders(source);
}
