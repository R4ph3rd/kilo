// Pure helpers of the « Commandes » screen and of the pickup at the till (K-POS-039).
import {
  estimateLine,
  newId,
  pickupContext,
  TRIAL_ORDER_ID_PREFIX,
  type Order,
  type PickupWeighLine,
  type TicketDraft,
  type TillDraft,
} from '@kilo/core';
import type { OrderDetailLine } from '@kilo/design-system';
import { t } from '../../i18n';

/** The till ticket of a ready order: piece lines prefilled, weighed lines left to weigh. */
export function pickupDraft(till: TillDraft): TicketDraft {
  const lines: TicketDraft['lines'] = [];
  for (const l of till.lines) {
    if (l.kind === 'unit')
      lines.push({
        kind: 'unit',
        productId: l.productId,
        quantityMilli: l.quantityMilli,
        snapshotId: l.priceSnapshotId,
        ...(l.orderPrice ? { orderPrice: l.orderPrice } : {}),
      });
  }
  return { id: newId(), lines, order: pickupContext(till) };
}

/** The order a ticket refers to: its pickup context, or the order price of one of its lines. */
export function referencedOrderId(draft: TicketDraft): string | null {
  if (draft.order) return draft.order.orderId;
  for (const l of draft.lines) if (l.kind !== 'free' && l.orderPrice) return l.orderPrice.orderId;
  return null;
}

/**
 * The ticket without its order: no pickup context, and the order lines lose their frozen price and
 * price pin, so they are charged at the current price.
 */
export function withoutOrder(draft: TicketDraft): TicketDraft {
  const { order: _order, ...rest } = draft;
  void _order;
  return {
    ...rest,
    lines: draft.lines.map((l) => {
      if (l.kind === 'free' || !l.orderPrice) return l;
      if (l.kind === 'label_price') {
        const { orderPrice: _price, ...label } = l;
        void _price;
        return label;
      }
      const { orderPrice: _price, snapshotId: _pin, ...line } = l;
      void _price;
      void _pin;
      return line;
    }),
  };
}

const WEIGHED_KINDS = new Set(['weight', 'label_weight', 'label_price']);

/** Weighed lines of the pickup not yet on the ticket (a cancelled line counts as not on it). */
export function pendingWeigh(draft: TicketDraft): PickupWeighLine[] {
  const ctx = draft.order;
  if (!ctx) return [];
  const cancelled = new Set(draft.cancelledLineIndexes ?? []);
  return ctx.weigh.filter(
    (w) =>
      !ctx.skipped.includes(w.productId) &&
      !draft.lines.some(
        (l, i) =>
          !cancelled.has(i) &&
          WEIGHED_KINDS.has(l.kind) &&
          'productId' in l &&
          l.productId === w.productId,
      ),
  );
}

/**
 * The order a validated ticket collects: the pickup context, or the order price reference of a
 * line (a ticket recovered after an interruption keeps it). Null when the ticket sold nothing of
 * the order.
 */
export function collectedOrderId(draft: TicketDraft): string | null {
  const cancelled = new Set(draft.cancelledLineIndexes ?? []);
  const active = draft.lines.filter((_, i) => !cancelled.has(i));
  if (draft.order) {
    const ids = new Set(draft.order.productIds);
    return active.some((l) => 'productId' in l && ids.has(l.productId ?? ''))
      ? draft.order.orderId
      : null;
  }
  for (const l of active) if (l.kind !== 'free' && l.orderPrice) return l.orderPrice.orderId;
  return null;
}

/** Queue order: pickup slot, then order number. */
export const bySlot = (a: Order, b: Order): number =>
  a.slot.start < b.slot.start
    ? -1
    : a.slot.start > b.slot.start
      ? 1
      : a.number.localeCompare(b.number, 'fr', { numeric: true });

const PARIS = 'Europe/Paris';
const dayKey = (d: Date) => d.toLocaleDateString('fr-CA', { timeZone: PARIS });
const hhmm = (d: Date) =>
  d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: PARIS });

/** « Aujourd’hui 10:30 », « Demain 10:30 » or « mar. 30/12 10:30 ». */
export function slotLabel(start: string, nowIso: string): string {
  const d = new Date(start);
  const now = new Date(nowIso);
  const time = hhmm(d);
  if (dayKey(d) === dayKey(now)) return t('orders.slot.today', { time });
  // Noon UTC of today's Paris day plus one day: the next Paris day, whatever the clock change.
  const tomorrow = new Date(`${dayKey(now)}T12:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  if (dayKey(d) === dayKey(tomorrow)) return t('orders.slot.tomorrow', { time });
  const date = d.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    timeZone: PARIS,
  });
  return `${date} ${time}`;
}

/** Grams as typed by the customer: « 500 g », « 1,5 kg ». Integer maths. */
export function gramsLabel(g: number): string {
  if (g < 1000) return `${g} g`;
  const frac = String(g % 1000)
    .padStart(3, '0')
    .replace(/0+$/, '');
  return `${Math.floor(g / 1000)}${frac ? `,${frac}` : ''} kg`;
}

/** Lines of the order as the detail shows them. */
export function detailLines(order: Order): OrderDetailLine[] {
  return order.lines.map((l, i) => {
    const amount = estimateLine(l);
    const pieces = Math.floor(l.quantity / 1000);
    return {
      id: String(i),
      name: l.priceSnapshot.label,
      quantity:
        l.kind === 'unit'
          ? t(pieces > 1 ? 'orders.qty.pieces' : 'orders.qty.piece', { count: pieces })
          : t('orders.qty.toWeigh', { weight: gramsLabel(l.quantity) }),
      estimated: l.kind === 'weight',
      total: amount.ok ? amount.value : 0,
      unavailable: order.unavailableLineIndexes.includes(i),
      // Append-only: a line marked unavailable stays so.
      ...(order.unavailableLineIndexes.includes(i)
        ? { toggleDisabled: true, toggleHint: t('orders.detail.unavailableHint') }
        : {}),
    };
  });
}

export const isEstimated = (order: Order): boolean =>
  order.lines.some((l, i) => l.kind === 'weight' && !order.unavailableLineIndexes.includes(i));

export const servedCount = (order: Order): number =>
  order.lines.length - order.unavailableLineIndexes.length;

/** `tel:` link: digits and a leading plus only. */
export const telHref = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** A sample order of the trial data: nobody to contact, never asked to the server. */
export const isTrialOrder = (orderId: string): boolean => orderId.startsWith(TRIAL_ORDER_ID_PREFIX);
