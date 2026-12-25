// Click and collect orders (M9, K-PLT-132), desktop side. Orders arrive by sync (`order.placed`
// is written by the server); the till appends the follow-up events, also offline. No personal
// data here (D1): the customer's name and phone are fetched from the server and never stored.
import {
  encodeOrderSettings,
  isOrderNumber,
  ORDER_CANCEL_REASONS,
  ORDER_SETTINGS_KEY,
  orderStateMachine,
  projectOrders,
  validateOrderSettings,
  type EventDraft,
  type Id,
  type Order,
  type OrderAction,
  type OrderCancelReason,
  type OrderSettings,
  type OrderLine,
  type PickupSlot,
  TRIAL_ORDER_ID_PREFIX,
} from '@kilo/core';
import { can, type Action } from '../users/roles.js';
import { KiloError } from './errors.js';
import type { PosDeps } from './pos-commands.js';
import type { KiloState } from './state.js';

/** A sample order of a trial dataset. No customer data: the customer is a generated id. */
export interface TrialOrderInput {
  number: string;
  slot: PickupSlot;
  lines: OrderLine[];
  estimatedTotalMicros: number;
}

export function createOrderCommands(deps: PosDeps) {
  const { command, emit, actor, makeId } = deps;

  function need(s: KiloState, action: Action): void {
    const role = deps.role(s);
    if (!role || !can(role, action))
      throw new KiloError('forbidden', `${role ?? 'unknown role'} cannot ${action}`);
  }

  const find = (s: KiloState, id: Id): Order => {
    const order = projectOrders(s.orders).find((o) => o.id === id);
    if (!order) throw new KiloError('not_found', `order ${id}`);
    return order;
  };

  /** Applies a transition: refused (`order_state`) when the state machine says so. */
  function check(order: Order, action: OrderAction): void {
    if (!orderStateMachine(order.status, action, 'store').ok)
      throw new KiloError('order_state', `order ${order.number} is ${order.status}`, order.status);
  }

  async function run(s: KiloState, draft: EventDraft, id: Id): Promise<Order> {
    await emit([draft]);
    return find(s, id);
  }

  function needTrialStore(s: KiloState): void {
    need(s, 'settings');
    if (!s.trialStore)
      throw new KiloError('forbidden', 'sample orders are written on a trial store only');
  }

  return {
    /**
     * Trial stores only (K-PLT-140): writes a sample `order.placed` on this register's chain.
     * Real orders are written by the server.
     */
    placeTrialOrder(input: TrialOrderInput): Promise<Order> {
      return command(async (s) => {
        needTrialStore(s);
        if (!isOrderNumber(input.number)) throw new KiloError('invalid_input', 'bad order number');
        const orderId = `${TRIAL_ORDER_ID_PREFIX}${makeId()}`;
        return run(
          s,
          {
            type: 'order.placed',
            actor,
            payload: {
              orderId,
              number: input.number,
              customerId: `${TRIAL_ORDER_ID_PREFIX}${makeId()}`,
              slot: input.slot,
              lines: input.lines,
              estimatedTotalMicros: input.estimatedTotalMicros,
            },
          },
          orderId,
        );
      });
    },

    /** Trial stores only: a sample order the customer cancelled before acceptance. */
    cancelTrialOrderByCustomer(orderId: Id): Promise<Order> {
      return command(async (s) => {
        needTrialStore(s);
        const order = find(s, orderId);
        if (
          !orderId.startsWith(TRIAL_ORDER_ID_PREFIX) ||
          !orderStateMachine(order.status, 'cancel', 'customer').ok
        )
          throw new KiloError('order_state', `order ${order.number} is ${order.status}`);
        return run(
          s,
          {
            type: 'order.cancelled',
            actor,
            payload: { orderId, by: 'customer', reason: 'customer_request' },
          },
          orderId,
        );
      });
    },

    /** « Accepter ». A second call writes nothing. */
    acceptOrder(orderId: Id): Promise<Order> {
      return command(async (s) => {
        need(s, 'sell');
        const order = find(s, orderId);
        if (order.status === 'accepted') return order;
        check(order, 'accept');
        return run(s, { type: 'order.accepted', actor, payload: { orderId } }, orderId);
      });
    },

    /** A line out of stock (D4), only while the order is accepted. */
    markLineUnavailable(orderId: Id, lineIndex: number): Promise<Order> {
      return command(async (s) => {
        need(s, 'sell');
        const order = find(s, orderId);
        if (!Number.isInteger(lineIndex) || lineIndex < 0 || lineIndex >= order.lines.length)
          throw new KiloError('invalid_input', 'unknown order line');
        check(order, 'line_unavailable');
        if (order.unavailableLineIndexes.includes(lineIndex)) return order;
        return run(
          s,
          { type: 'order.line_unavailable', actor, payload: { orderId, lineIndex } },
          orderId,
        );
      });
    },

    /** « Prête ». */
    markOrderReady(orderId: Id): Promise<Order> {
      return command(async (s) => {
        need(s, 'sell');
        const order = find(s, orderId);
        if (order.status === 'ready') return order;
        check(order, 'ready');
        return run(s, { type: 'order.ready', actor, payload: { orderId } }, orderId);
      });
    },

    /** Cancellation by the store, until pickup. */
    cancelOrder(orderId: Id, reason: OrderCancelReason = 'other'): Promise<Order> {
      return command(async (s) => {
        need(s, 'sell');
        if (!ORDER_CANCEL_REASONS.includes(reason))
          throw new KiloError('invalid_input', 'unknown cancel reason');
        const order = find(s, orderId);
        if (order.status === 'cancelled') return order;
        check(order, 'cancel');
        return run(
          s,
          { type: 'order.cancelled', actor, payload: { orderId, by: 'store', reason } },
          orderId,
        );
      });
    },

    /** Links a ready order to the ticket of the pickup. The ticket must already be sold. */
    collectOrder(orderId: Id, ticketId: Id): Promise<Order> {
      return command(async (s) => {
        need(s, 'sell');
        const order = find(s, orderId);
        if (order.status === 'collected' && order.ticketId === ticketId) return order;
        check(order, 'collect');
        if (!s.salesById.has(ticketId))
          throw new KiloError('not_found', `ticket ${ticketId} is not sold`);
        return run(s, { type: 'order.collected', actor, payload: { orderId, ticketId } }, orderId);
      });
    },

    /** Manager only (`settings`). Online orders on or off, slots and opening hours. */
    saveOrderSettings(settings: OrderSettings): Promise<OrderSettings> {
      return command(async (s) => {
        need(s, 'settings');
        const problem = validateOrderSettings(settings);
        if (problem) throw new KiloError('invalid_input', problem);
        const clean: OrderSettings = {
          enabled: settings.enabled,
          slotMinutes: settings.slotMinutes,
          minPrepMinutes: settings.minPrepMinutes,
          maxDaysAhead: settings.maxDaysAhead,
          openingHours: settings.openingHours,
        };
        const value = encodeOrderSettings(clean);
        if (s.settings.get(ORDER_SETTINGS_KEY) !== value)
          await emit([
            { type: 'settings.changed', actor, payload: { key: ORDER_SETTINGS_KEY, value } },
          ]);
        return clean;
      });
    },
  };
}
