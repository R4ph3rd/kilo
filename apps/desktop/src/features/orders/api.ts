// Server calls of the order screens (K-POS-039). Personal data travels here only: it is shown and
// dropped, never written to the desktop database, an event or a log.
import type { OrderContact, OrderContactsResponse, PasswordResetResponse } from '@kilo/core';
import { serverBase } from '../storefront/serverLinks';

export interface ServerAccess {
  url: string;
  token: string;
}

export type ApiFailure = 'offline' | 'forbidden' | 'unknown';
export type ApiResult<T> = { ok: true; value: T } | { ok: false; reason: ApiFailure };

async function call<T>(
  server: ServerAccess,
  path: string,
  method: 'GET' | 'POST',
): Promise<ApiResult<T>> {
  const base = serverBase(server);
  if (base === null) return { ok: false, reason: 'offline' };
  let res: Response;
  try {
    res = await window.fetch(`${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${server.token}` },
      cache: 'no-store',
    });
  } catch {
    return { ok: false, reason: 'offline' };
  }
  if (res.status === 401 || res.status === 403) return { ok: false, reason: 'forbidden' };
  if (!res.ok) return { ok: false, reason: 'unknown' };
  try {
    return { ok: true, value: (await res.json()) as T };
  } catch {
    return { ok: false, reason: 'unknown' };
  }
}

/** The server takes at most 100 ids per call. */
export async function fetchContacts(
  server: ServerAccess,
  orderIds: string[],
): Promise<ApiResult<OrderContact[]>> {
  const out: OrderContact[] = [];
  for (let i = 0; i < orderIds.length; i += 100) {
    const ids = orderIds.slice(i, i + 100).map(encodeURIComponent);
    const r = await call<OrderContactsResponse>(
      server,
      `/v1/orders/contacts?ids=${ids.join(',')}`,
      'GET',
    );
    if (!r.ok) return r;
    out.push(...r.value.contacts);
  }
  return { ok: true, value: out };
}

export const resetCustomerPassword = (server: ServerAccess, customerId: string) =>
  call<PasswordResetResponse>(
    server,
    `/v1/customers/${encodeURIComponent(customerId)}/password-reset`,
    'POST',
  );
