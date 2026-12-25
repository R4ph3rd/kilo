import type { IconName } from '../Icon/Icon';
import type { Tone } from '../Badge/Badge';

/** Life cycle of a click and collect order (mirrors the core order state machine). */
export type OrderStatus = 'placed' | 'accepted' | 'ready' | 'collected' | 'cancelled';

export type OrderStatusLabels = Record<OrderStatus, string>;

export const ORDER_STATUS_LABELS: OrderStatusLabels = {
  placed: 'Reçue',
  accepted: 'Acceptée',
  ready: 'Prête',
  collected: 'Retirée',
  cancelled: 'Annulée',
};

export const ORDER_STATUS_ICON: Record<OrderStatus, IconName> = {
  placed: 'clock',
  accepted: 'list',
  ready: 'box',
  collected: 'cart',
  cancelled: 'x',
};

export const ORDER_STATUS_TONE: Record<OrderStatus, Tone> = {
  placed: 'info',
  accepted: 'lilac',
  ready: 'leaf',
  collected: 'neutral',
  cancelled: 'danger',
};

/** « 0 ligne », « 1 ligne », « 2 lignes » (rule R-N2). */
export const lineCountLabel = (n: number): string => `${n} ${n > 1 ? 'lignes' : 'ligne'}`;
