// Sample orders of a trial store (« magasin d'essai », K-PLT-140). No server takes these orders:
// the trial data loader writes them on the register's own chain. Their ids carry a prefix that no
// server order id has, so the sync can accept them without opening `order.placed` to registers.

export const TRIAL_ORDER_ID_PREFIX = 'trial-';

const isTrialId = (v: unknown): boolean =>
  typeof v === 'string' && v.startsWith(TRIAL_ORDER_ID_PREFIX);

/**
 * True for the two order events that are normally written by the server only, when they carry
 * trial ids: `order.placed` and a cancellation by the customer. `raw` is untrusted. The caller
 * must still check that the store is a trial store.
 */
export function isTrialOrderEvent(raw: unknown): boolean {
  const e = raw as { type?: unknown; payload?: Record<string, unknown> | null } | null;
  const p = e?.payload;
  if (!p) return false;
  if (e.type === 'order.placed') return isTrialId(p.orderId) && isTrialId(p.customerId);
  return e.type === 'order.cancelled' && p.by === 'customer' && isTrialId(p.orderId);
}
