// Pure checkout rules of the store: what can be ordered, how slots and errors read.
import type {
  OrderStatus,
  PublicOrderTimes,
  OrderRequestLine,
  PickupSlot,
  PublicOrderLine,
  PublicOrderRequest,
} from '@kilo/core';
import type { OrderSummaryLine, PickupDayOption } from '@kilo/design-system';
import { t } from '../i18n';
import type { ResolvedLine } from './cart';
import { weightLabel } from './money';
import { ApiError } from './orders';

const PARIS = 'Europe/Paris';

const fmt = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: PARIS, ...options });

const dayKey = fmt({ year: 'numeric', month: '2-digit', day: '2-digit' });
const dayChip = fmt({ weekday: 'short', day: '2-digit', month: '2-digit' });
const dayLong = fmt({ weekday: 'long', day: '2-digit', month: '2-digit' });
const time = fmt({ hour: '2-digit', minute: '2-digit' });
const date = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' });

export const formatTime = (iso: string): string => time.format(new Date(iso));
export const formatDate = (iso: string): string => date.format(new Date(iso));

const dayMonth = fmt({ day: '2-digit', month: '2-digit' });

/** Paris time of each step; the date too for a step on another day than the order was placed. */
export function stepTimes(times: PublicOrderTimes): Partial<Record<OrderStatus, string>> {
  const first = dayKey.format(new Date(times.placed));
  return Object.fromEntries(
    Object.entries(times).map(([step, iso]) => {
      const at = new Date(iso);
      return [
        step,
        dayKey.format(at) === first ? time.format(at) : `${dayMonth.format(at)} ${time.format(at)}`,
      ];
    }),
  );
}

/** « mardi 29/12 à 10:30 » */
export function formatSlot(slot: PickupSlot): string {
  return t('slot.at', {
    day: dayLong.format(new Date(slot.start)),
    time: formatTime(slot.start),
  });
}

/** Slots grouped by Paris calendar day. The slot id is its start instant. */
export function slotDays(slots: readonly PickupSlot[]): PickupDayOption[] {
  const days = new Map<string, PickupDayOption>();
  for (const slot of slots) {
    const at = new Date(slot.start);
    const id = dayKey.format(at);
    let day = days.get(id);
    if (!day) days.set(id, (day = { id, label: dayChip.format(at), slots: [] }));
    day.slots.push({ id: slot.start, label: formatTime(slot.start) });
  }
  return [...days.values()];
}

/** Lines that can be ordered: products on sale. Baskets are composed in store (D11). */
export const orderableLines = (lines: readonly ResolvedLine[]): ResolvedLine[] =>
  lines.filter((l) => l.status === 'ok' && l.state.kind === 'product');

export const basketLines = (lines: readonly ResolvedLine[]): ResolvedLine[] =>
  lines.filter((l) => l.status === 'ok' && l.state.kind === 'offer');

export function toRequestLines(lines: readonly ResolvedLine[]): OrderRequestLine[] {
  return orderableLines(lines).map((l) =>
    l.weighed
      ? { productId: l.state.id, kind: 'weight', quantity: l.state.weight! }
      : { productId: l.state.id, kind: 'unit', quantity: l.state.quantity * 1000 },
  );
}

const pieces = (n: number): string =>
  t(n > 1 ? 'count.pieces.other' : 'count.pieces.one', { count: n });

export function summaryLines(
  lines: readonly ResolvedLine[],
  view: (l: ResolvedLine) => Pick<OrderSummaryLine, 'imageSrc' | 'category'>,
): OrderSummaryLine[] {
  return orderableLines(lines).map((l) => ({
    id: l.state.key,
    name: l.product!.name,
    ...view(l),
    quantity: l.weighed ? weightLabel(l.state.weight!) : pieces(l.state.quantity),
    estimated: l.estimated,
    total: l.lineTotal,
  }));
}

/** Lines of an order as the server froze them. An unavailable line costs nothing. */
export function orderSummaryLines(lines: readonly PublicOrderLine[]): OrderSummaryLine[] {
  return lines.map((l, i) => {
    const quantity = l.kind === 'weight' ? weightLabel(l.quantity) : pieces(l.quantity / 1000);
    return {
      id: `${i}:${l.productId}`,
      name: l.label,
      quantity: l.unavailable ? t('order.notServed', { quantity }) : quantity,
      estimated: l.kind === 'weight' && !l.unavailable,
      total: l.unavailable ? 0 : l.estimatedTotalMicros,
    };
  });
}

export const NAME_PATTERN = /^\P{Cc}{1,80}$/u;
export const PHONE_PATTERN = /^\+?[0-9 ().-]{6,20}$/;
export const EMAIL_PATTERN = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 200;

/** 32 hex characters; `crypto.randomUUID` is missing on a plain-http store network. */
export function newIdempotencyKey(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Same content, same key: a retry after a lost answer never orders twice. */
export function requestFingerprint(body: PublicOrderRequest): string {
  return JSON.stringify([body.lines, body.slot, body.name, body.phone]);
}

export function retryText(seconds: number | undefined): string {
  if (!seconds) return t('api.rateLimit');
  const minutes = Math.ceil(seconds / 60);
  return t(minutes > 1 ? 'api.rateLimitMinutes' : 'api.rateLimitSoon', { minutes });
}

/** Failure of any call, in plain French. `names` gives the product of each request line. */
export function apiMessage(error: unknown, names: readonly string[] = []): string {
  if (!(error instanceof ApiError)) return t('api.server');
  switch (error.code) {
    case 'network':
      return t('api.network');
    case 'too_many_requests':
      return retryText(error.details.retryAfter);
    case 'invalid_order':
      return [
        ...new Set(
          (error.details.errors ?? []).map((e) => {
            const name = e.lineIndex === undefined ? undefined : names[e.lineIndex];
            const text = t(`order.error.${e.code}`);
            return name ? t('order.error.line', { name, text }) : text;
          }),
        ),
      ].join(' ');
    case 'invalid_fields':
      return t('api.fields');
    case 'idempotency_conflict':
      return t('api.conflict');
    case 'invalid_credentials':
      return t('auth.badCredentials');
    case 'signup_failed':
      return t('auth.signupFailed');
    case 'unauthorized':
      return t('auth.expired');
    case 'not_cancellable':
      return t('order.notCancellable');
    case 'order_open':
      return t('guestErase.open');
    case 'not_guest_order':
      return t('guestErase.notGuest');
    case 'order_not_found':
      return t('order.notFoundText');
    default:
      return t('api.server');
  }
}

/** Where the order link leads, in full, for the customer to keep. */
export function orderUrl(number: string, token: string): string {
  const url = new URL(window.location.href);
  url.hash = `#/commande/${encodeURIComponent(number)}?token=${encodeURIComponent(token)}`;
  return url.toString();
}
