// Client of the public order and account API (K-PLT-132). Personal data goes to the server only:
// nothing here is logged, and nothing is kept on the device except a bearer session token
// (sessionStorage) and order links (number and status token, no identity).
import type {
  CustomerPasswordChangeRequest,
  CustomerProfile,
  CustomerSession,
  CustomerSignInRequest,
  CustomerSignUpRequest,
  PublicOrder,
  PublicOrderErrorResponse,
  PublicOrderingResponse,
  PublicOrderList,
  PublicOrderPlaced,
  PublicOrderRequest,
} from '@kilo/core';

export const SESSION_STORAGE_KEY = 'kilo.store.session';
export const ORDER_LINKS_KEY = 'kilo.store.orders.v1';
const MAX_LINKS = 20;

export class ApiError extends Error {
  constructor(
    /** 0 when the server could not be reached. */
    readonly status: number,
    readonly code: string,
    readonly details: {
      fields?: string[];
      errors?: PublicOrderErrorResponse['errors'];
      retryAfter?: number;
    } = {},
  ) {
    super(code);
  }
}

export interface OrderApi {
  ordering(): Promise<PublicOrderingResponse>;
  signUp(body: CustomerSignUpRequest): Promise<CustomerSession>;
  signIn(body: CustomerSignInRequest): Promise<CustomerSession>;
  signOut(): Promise<void>;
  me(): Promise<CustomerProfile>;
  myOrders(): Promise<PublicOrder[]>;
  erase(): Promise<void>;
  changePassword(body: CustomerPasswordChangeRequest): Promise<void>;
  /** A guest erases the name and phone of a finished order. */
  eraseGuestOrder(orderNumber: string, token: string): Promise<void>;
  place(body: PublicOrderRequest, idempotencyKey: string): Promise<PublicOrderPlaced>;
  order(orderNumber: string, token: string): Promise<PublicOrder>;
  cancel(orderId: string, token: string): Promise<PublicOrder>;
  /** Drops the local session token. */
  forget(): void;
}

function readToken(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function createOrderApi(apiBaseUrl: string, fetchImpl: typeof fetch = fetch): OrderApi {
  // Bearer transport only: with the session cookie there is no token to keep.
  let token = readToken();

  const keep = (next: string | null) => {
    token = next;
    try {
      if (next) window.sessionStorage.setItem(SESSION_STORAGE_KEY, next);
      else window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Storage blocked: the token lives in memory for this page.
    }
  };

  async function request<T>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<T> {
    let res: Response;
    try {
      res = await fetchImpl(`${apiBaseUrl}/v1/public${path}`, {
        method,
        headers: {
          ...headers,
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new ApiError(0, 'network');
    }
    if (res.status === 204) return undefined as T;
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      // A refused token is dead: forget it so the next call does not send it again.
      if (res.status === 401 && data?.error === 'unauthorized') keep(null);
      const retry = Number(res.headers?.get?.('retry-after'));
      throw new ApiError(res.status, typeof data?.error === 'string' ? data.error : 'server', {
        fields: data?.fields as string[] | undefined,
        errors: data?.errors as PublicOrderErrorResponse['errors'] | undefined,
        retryAfter: Number.isFinite(retry) && retry > 0 ? retry : undefined,
      });
    }
    if (data === null) throw new ApiError(res.status, 'server');
    return data as T;
  }

  const session = async (path: string, body: unknown) => {
    keep(null);
    const s = await request<CustomerSession>('POST', path, body);
    if (s.transport === 'bearer' && s.token) keep(s.token);
    return s;
  };

  return {
    ordering: () => request('GET', '/ordering'),
    signUp: (body) => session('/customers', body),
    signIn: (body) => session('/sessions', body),
    async signOut() {
      try {
        await request<void>('DELETE', '/sessions/current');
      } finally {
        keep(null);
      }
    },
    me: () => request('GET', '/me'),
    myOrders: async () => (await request<PublicOrderList>('GET', '/me/orders')).orders,
    async erase() {
      await request<void>('POST', '/me/erase');
      keep(null);
    },
    changePassword: (body) => request<void>('POST', '/me/password', body),
    eraseGuestOrder: (orderNumber, statusToken) =>
      request<void>(
        'POST',
        `/orders/${encodeURIComponent(orderNumber)}/erase?token=${encodeURIComponent(statusToken)}`,
      ),
    place: (body, key) => request('POST', '/orders', body, { 'idempotency-key': key }),
    order: (orderNumber, statusToken) =>
      request(
        'GET',
        `/orders/${encodeURIComponent(orderNumber)}?token=${encodeURIComponent(statusToken)}`,
      ),
    cancel: (orderId, statusToken) =>
      request('POST', `/orders/${encodeURIComponent(orderId)}/cancel`, { token: statusToken }),
    forget: () => keep(null),
  };
}

/** Link to a placed order, kept on this device so a guest can come back to it. */
export interface OrderLink {
  number: string;
  token: string;
}

export function loadOrderLinks(): OrderLink[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(ORDER_LINKS_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (l): l is OrderLink =>
        typeof l === 'object' &&
        l !== null &&
        typeof (l as OrderLink).number === 'string' &&
        typeof (l as OrderLink).token === 'string',
    );
  } catch {
    return [];
  }
}

export function saveOrderLink(link: OrderLink): void {
  const rest = loadOrderLinks().filter((l) => l.number !== link.number);
  try {
    window.localStorage.setItem(
      ORDER_LINKS_KEY,
      JSON.stringify([link, ...rest].slice(0, MAX_LINKS)),
    );
  } catch {
    // Storage blocked: the confirmation page still shows the link.
  }
}

export function clearOrderLinks(): void {
  try {
    window.localStorage.removeItem(ORDER_LINKS_KEY);
  } catch {
    // Nothing to clear.
  }
}
