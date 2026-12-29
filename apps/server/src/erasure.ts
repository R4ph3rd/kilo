// FISCAL: RGPD erasure (D1, D7). One audit path for the customer's request, the guest's request
// and the retention purge: a `customer.erased` event on the server chain (opaque id only), then
// the personal fields are blanked. No row and no event is ever deleted. The event is written
// first: if blanking fails, the next attempt writes a second event and blanks, never the reverse.
import { withServerChain, type AppendServerEvents } from './server-events.js';
import type { ServerEventRepository } from './repository.js';

/** Provisional (D7, M9-6). */
export const DEFAULT_RETENTION_MONTHS = 24;
export const RETENTION_INTERVAL_MS = 24 * 3600_000;

/** The customer id a guest order carries in events. */
export const guestCustomerId = (orderId: string): string => `guest-${orderId}`;

const erasedEvent = (customerId: string) =>
  ({ type: 'customer.erased', actor: 'system', payload: { customerId } }) as const;

/** To be called while holding the server chain (`withServerChain`). */
export async function eraseAccount(
  repo: ServerEventRepository,
  append: AppendServerEvents,
  storeId: string,
  customerId: string,
  now: number,
): Promise<void> {
  await append([erasedEvent(customerId)]);
  await repo.eraseCustomer(storeId, customerId, now);
}

/** To be called while holding the server chain (`withServerChain`). */
export async function eraseGuestOrder(
  repo: ServerEventRepository,
  append: AppendServerEvents,
  storeId: string,
  orderId: string,
  now: number,
): Promise<void> {
  await append([erasedEvent(guestCustomerId(orderId))]);
  await repo.eraseOrderContact(storeId, orderId, now);
}

/**
 * Parses `KILO_PII_RETENTION_MONTHS`. Unset or empty: the default. Anything but a whole number of
 * months from 1 to 600 throws: a mistake here would erase data or keep it for ever.
 */
export function parseRetentionMonths(raw: string | undefined): number {
  const v = raw?.trim();
  if (!v) return DEFAULT_RETENTION_MONTHS;
  const n = /^\d{1,3}$/.test(v) ? Number(v) : 0;
  if (n < 1 || n > 600)
    throw new Error(
      'KILO_PII_RETENTION_MONTHS : valeur non reconnue, le serveur ne démarre pas. Indiquez un ' +
        'nombre entier de mois de 1 à 600 (ou laissez vide).',
    );
  return n;
}

/** `now` minus `months` calendar months (UTC); the day is clamped to the target month. */
export function retentionCutoff(now: number, months: number): number {
  const d = new Date(now);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.getTime();
}

export interface PurgeResult {
  customers: number;
  guestOrders: number;
}

/** Erases, in every store, what is older than the retention period. Safe to run again. */
export async function purgeExpiredPersonalData(
  repo: ServerEventRepository,
  now: () => number,
  months: number,
): Promise<PurgeResult> {
  const result: PurgeResult = { customers: 0, guestOrders: 0 };
  for (const storeId of await repo.storeIds()) {
    const before = retentionCutoff(now(), months);
    await withServerChain(repo, storeId, now, async (append) => {
      // Listed under the lock: an order placed meanwhile keeps its account.
      for (const customerId of await repo.expiredCustomers(storeId, before)) {
        await eraseAccount(repo, append, storeId, customerId, now());
        result.customers++;
      }
      for (const orderId of await repo.expiredGuestOrders(storeId, before)) {
        await eraseGuestOrder(repo, append, storeId, orderId, now());
        result.guestOrders++;
      }
    });
  }
  return result;
}

export interface RetentionJob {
  /** Runs one purge now. Never rejects; calls while one is running share it. */
  run(): Promise<void>;
  stop(): void;
}

/** Daily purge. `run()` is called by the caller at start. Logs counts and error codes only. */
export function retentionJob(
  repo: ServerEventRepository,
  months: number,
  {
    now = Date.now,
    intervalMs = RETENTION_INTERVAL_MS,
    log = (line: string) => console.log(line),
  }: { now?: () => number; intervalMs?: number; log?: (line: string) => void } = {},
): RetentionJob {
  let running: Promise<void> | undefined;
  const run = (): Promise<void> =>
    (running ??= purgeExpiredPersonalData(repo, now, months)
      .then(({ customers, guestOrders }) => {
        if (customers + guestOrders > 0)
          log(`retention purge: ${customers} account(s), ${guestOrders} guest order(s) erased`);
      })
      .catch((err: unknown) => {
        log(`retention purge failed (${(err as { code?: string }).code ?? 'unknown'}), will retry`);
      })
      .finally(() => {
        running = undefined;
      }));
  const timer = setInterval(() => void run(), intervalMs);
  timer.unref();
  return { run, stop: () => clearInterval(timer) };
}
