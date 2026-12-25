// Click and collect (M9, K-PLT-132): customer accounts, the public order API, and the device
// routes for order contacts and password reset.
//
// Personal data (D1) goes only to the `CustomerStore` tables. Events carry opaque customer ids
// and order numbers. Nothing from a request body is logged or echoed in an error.
import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import {
  availableSlots,
  buildOrderingStorefront,
  estimateLine,
  isOrderNumber,
  orderStateMachine,
  priceOrder,
  projectOrders,
  randomOrderNumber,
  validateOrderRequest,
  type CustomerProfile,
  type CustomerSession,
  type Order,
  type OrderContact,
  type PublicOrder,
  type PublicOrderingResponse,
  type PublicOrderErrorResponse,
  type PublicOrderPlaced,
} from '@kilo/core';
import type { FastifyInstance, FastifyReply, FastifyRequest, RouteShorthandOptions } from 'fastify';
import { loadServerKey } from './archive.js';
import type { DeviceIdentity } from './auth.js';
import type { CustomerRecord } from './customer-store.js';
import { eraseAccount, eraseGuestOrder, guestCustomerId } from './erasure.js';
import { FailureLimiter, generateToken, safeEqual, sha256Hex } from './pairing.js';
import {
  hashPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  temporaryPassword,
  verifyPassword,
} from './passwords.js';
import type { ServerEventRepository } from './repository.js';
import { withServerChain } from './server-events.js';
import type { StorefrontApi } from './storefront.js';

export const PUBLIC_BODY_LIMIT_BYTES = 16 * 1024;
export const SESSION_TTL_MS = 30 * 24 * 3600_000;
export const SESSION_COOKIE = 'kilo_session';

/** Provisional limits per client address (D9, M9-8). */
export const RATE_LIMITS = {
  order: { max: 10, windowMs: 10 * 60_000 },
  signup: { max: 5, windowMs: 60 * 60_000 },
  signin: { max: 20, windowMs: 15 * 60_000 },
  read: { max: 120, windowMs: 60_000 },
} as const;
/** Failed sign-ins on one email before it is locked for a while (provisional). */
export const SIGNIN_MAX_FAILURES = 5;
export const SIGNIN_LOCKOUT_MS = 15 * 60_000;

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const PHONE = /^\+?[0-9 ().-]{6,20}$/;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{16,128}$/;
// Control characters are refused in names.
const NAME = /^\P{Cc}{1,80}$/u;

/** Fixed window counter per key, in memory. */
class WindowLimiter {
  private readonly hits = new Map<string, { since: number; n: number }>();
  constructor(private readonly limit: { max: number; windowMs: number }) {}

  /** 0 when allowed (and counted), else the milliseconds to wait. */
  take(key: string, now: number): number {
    if (this.hits.size > 10_000)
      for (const [k, v] of this.hits) if (now - v.since >= this.limit.windowMs) this.hits.delete(k);
    let h = this.hits.get(key);
    if (!h || now - h.since >= this.limit.windowMs) this.hits.set(key, (h = { since: now, n: 0 }));
    if (h.n >= this.limit.max) return h.since + this.limit.windowMs - now;
    h.n++;
    return 0;
  }
}

export interface OrderingOptions {
  repo: ServerEventRepository;
  now: () => number;
  identify: (req: FastifyRequest) => Promise<DeviceIdentity | undefined>;
  storefront: StorefrontApi;
  /** Published so that the store's privacy text follows the purge. */
  retentionMonths: number;
}

type Body = Record<string, unknown>;

const isObj = (v: unknown): v is Body => typeof v === 'object' && v !== null && !Array.isArray(v);

const str = (v: unknown, pattern: RegExp): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return pattern.test(t) ? t : undefined;
};

export function registerOrdering(app: FastifyInstance, opts: OrderingOptions): void {
  const { repo, now, storefront } = opts;
  const limiters = {
    order: new WindowLimiter(RATE_LIMITS.order),
    signup: new WindowLimiter(RATE_LIMITS.signup),
    signin: new WindowLimiter(RATE_LIMITS.signin),
    read: new WindowLimiter(RATE_LIMITS.read),
  };
  const emailFailures = new FailureLimiter(SIGNIN_MAX_FAILURES, SIGNIN_LOCKOUT_MS);
  /** Wrong current password on a password change, per account. */
  const passwordFailures = new FailureLimiter(SIGNIN_MAX_FAILURES, SIGNIN_LOCKOUT_MS);

  /* ------------------------------ helpers ------------------------------ */

  const tooMany = (reply: FastifyReply, waitMs: number) =>
    reply
      .code(429)
      .header('retry-after', String(Math.ceil(waitMs / 1000)))
      .send({ error: 'too_many_requests' });

  /** Rate limit and JSON only, run before the body is read. */
  const publicRoute = (limit?: keyof typeof limiters): RouteShorthandOptions => ({
    bodyLimit: PUBLIC_BODY_LIMIT_BYTES,
    onRequest: async (req, reply) => {
      reply.header('cache-control', 'no-store').header('x-content-type-options', 'nosniff');
      if (limit) {
        const wait = limiters[limit].take(req.ip, now());
        if (wait > 0) return tooMany(reply, wait);
      }
      const type = req.headers['content-type'];
      if (type !== undefined && !/^application\/json\s*(;|$)/i.test(type))
        return reply.code(415).send({ error: 'unsupported_media_type' });
    },
    errorHandler: (err, _req, reply) => {
      const status = (err as { statusCode?: number }).statusCode ?? 500;
      if (status >= 500) {
        // The code only: a database message could quote a value.
        app.log.error({ code: (err as { code?: string }).code }, 'public route failed');
        return reply.code(500).send({ error: 'server_error' });
      }
      return reply.code(status).send({ error: status === 413 ? 'too_large' : 'invalid_request' });
    },
  });

  async function storeOf(reply: FastifyReply): Promise<string | undefined> {
    const id = await storefront.defaultStoreId();
    if (typeof id !== 'string') {
      void reply.code(id.status).send({ error: id.error });
      return undefined;
    }
    if ((await repo.head(id)) === 0) {
      void reply.code(404).send({ error: 'store_not_found' });
      return undefined;
    }
    return id;
  }

  /** Storefront view for ordering and the orders, both up to date. */
  async function view(storeId: string) {
    storefront.projections.markDirty(storeId);
    const nowIso = new Date(now()).toISOString();
    return storefront.projections.with(storeId, (p) => ({
      nowIso,
      offerIds: new Set(Object.keys(p.source.offers)),
      storefront: buildOrderingStorefront(p.source, nowIso),
      orders: projectOrders(p.orders),
    }));
  }

  /** Cached per underlying repository (the installer may switch it while running). */
  const secrets = new WeakMap<object, Promise<string>>();
  /** Derived from the server key, which backups keep: no table of status tokens. */
  async function statusToken(storeId: string, orderId: string): Promise<string> {
    const origin = (repo as { current?: ServerEventRepository }).current ?? repo;
    let secret = secrets.get(origin);
    if (!secret) {
      secret = loadServerKey(repo, now).then((k) => String(k.privateKeyJwk.d));
      secrets.set(origin, secret);
      secret.catch(() => secrets.delete(origin));
    }
    return createHmac('sha256', await secret)
      .update(`order-status:${storeId}:${orderId}`)
      .digest('base64url');
  }

  async function publicOrder(storeId: string, o: Order): Promise<PublicOrder> {
    return {
      orderId: o.id,
      orderNumber: o.number,
      statusToken: await statusToken(storeId, o.id),
      status: o.status,
      slot: o.slot,
      lines: o.lines.map((l, i) => {
        const estimate = estimateLine(l);
        return {
          productId: l.productId,
          kind: l.kind,
          quantity: l.quantity,
          label: l.priceSnapshot.label,
          unitPriceTtcMicros: l.priceSnapshot.unitPriceTtcMicros,
          estimatedTotalMicros: estimate.ok ? estimate.value : 0,
          unavailable: o.unavailableLineIndexes.includes(i),
        };
      }),
      estimatedTotalMicros: o.estimatedTotalMicros,
      availableTotalMicros: o.availableTotalMicros,
      placedAt: o.placedAt,
      times: {
        placed: o.placedAt,
        ...(o.acceptedAt ? { accepted: o.acceptedAt } : {}),
        ...(o.readyAt ? { ready: o.readyAt } : {}),
        ...(o.collectedAt ? { collected: o.collectedAt } : {}),
        ...(o.cancelledAt ? { cancelled: o.cancelledAt } : {}),
      },
      guest: o.customer.customerId === guestCustomerId(o.id),
      ...(o.cancelledBy ? { cancelledBy: o.cancelledBy } : {}),
      ...(o.cancelReason ? { cancelReason: o.cancelReason } : {}),
      cancellable: orderStateMachine(o.status, 'cancel', 'customer').ok,
    };
  }

  /* ------------------------------ sessions ------------------------------ */

  function cookieToken(req: FastifyRequest): string | undefined {
    for (const part of (req.headers.cookie ?? '').split(';')) {
      const at = part.indexOf('=');
      if (at > 0 && part.slice(0, at).trim() === SESSION_COOKIE) return part.slice(at + 1).trim();
    }
    return undefined;
  }

  const originUrl = (req: FastifyRequest): URL | undefined => {
    try {
      return new URL(req.headers.origin ?? '');
    } catch {
      return undefined;
    }
  };
  const sameOrigin = (req: FastifyRequest): boolean => originUrl(req)?.host === req.headers.host;

  interface Signed {
    customer: CustomerRecord;
    tokenHash: string;
  }

  /**
   * The signed-in customer: `Authorization: Bearer`, else the session cookie. A write
   * authenticated by cookie must come from our own origin (CSRF). `null`: a credential was given
   * and refused (a reply was sent). `undefined`: none given.
   */
  async function session(
    req: FastifyRequest,
    reply: FastifyReply,
    storeId: string,
  ): Promise<Signed | null | undefined> {
    const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    const token = bearer ?? cookieToken(req);
    if (!token) return undefined;
    if (!bearer && req.method !== 'GET' && !sameOrigin(req)) {
      void reply.code(403).send({ error: 'csrf' });
      return null;
    }
    const tokenHash = sha256Hex(token);
    const s = await repo.findSession(tokenHash, now());
    const customer = s?.storeId === storeId ? await repo.findCustomer(storeId, s.customerId) : null;
    if (!customer || customer.erasedAt !== null) {
      void reply.code(401).send({ error: 'unauthorized' });
      return null;
    }
    return { customer, tokenHash };
  }

  /** As `session`, but required. */
  async function signedIn(
    req: FastifyRequest,
    reply: FastifyReply,
    storeId: string,
  ): Promise<Signed | undefined> {
    const s = await session(req, reply, storeId);
    if (s === undefined) void reply.code(401).send({ error: 'unauthorized' });
    return s ?? undefined;
  }

  const cookie = (value: string, maxAge: number) =>
    `${SESSION_COOKIE}=${value}; Path=/v1/public; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

  async function openSession(
    req: FastifyRequest,
    reply: FastifyReply,
    storeId: string,
    customerId: string,
  ): Promise<CustomerSession> {
    const token = generateToken();
    const expiresAt = now() + SESSION_TTL_MS;
    await repo.saveSession({
      tokenHash: sha256Hex(token),
      storeId,
      customerId,
      createdAt: now(),
      expiresAt,
    });
    const base = { customerId, expiresAt: new Date(expiresAt).toISOString() };
    // A `Secure` cookie only reaches the browser over https, or on localhost.
    const url = originUrl(req);
    const secure =
      url &&
      (url.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
    if (secure && sameOrigin(req)) {
      reply.header('set-cookie', cookie(token, SESSION_TTL_MS / 1000));
      return { ...base, transport: 'cookie' };
    }
    return { ...base, transport: 'bearer', token };
  }

  /* ------------------------------ public: ordering info ------------------------------ */

  app.get('/v1/public/ordering', publicRoute('read'), async (_req, reply) => {
    const storeId = await storeOf(reply);
    if (!storeId) return reply;
    const { storefront: sf, nowIso } = await view(storeId);
    const { enabled, openingHours, slotMinutes, minPrepMinutes, maxDaysAhead } = sf.ordering;
    const body: PublicOrderingResponse = {
      enabled,
      slots: enabled ? availableSlots(sf.ordering, openingHours, nowIso) : [],
      settings: { slotMinutes, minPrepMinutes, maxDaysAhead, openingHours },
      retentionMonths: opts.retentionMonths,
    };
    return body;
  });

  /* ------------------------------ public: accounts ------------------------------ */

  app.post<{ Body: unknown }>('/v1/public/customers', publicRoute('signup'), async (req, reply) => {
    const storeId = await storeOf(reply);
    if (!storeId) return reply;
    const body = isObj(req.body) ? req.body : {};
    const email = str(body.email, EMAIL)?.toLowerCase();
    const displayName = str(body.displayName, NAME);
    const phone = [undefined, null, ''].includes(body.phone as string)
      ? null
      : str(body.phone, PHONE);
    const password = body.password;
    const fields = [
      ...(email ? [] : ['email']),
      ...(displayName ? [] : ['displayName']),
      ...(phone === undefined ? ['phone'] : []),
      ...(typeof password === 'string' &&
      password.length >= PASSWORD_MIN_LENGTH &&
      password.length <= PASSWORD_MAX_LENGTH
        ? []
        : ['password']),
      ...(body.consent === true ? [] : ['consent']),
    ];
    if (fields.length > 0) return reply.code(400).send({ error: 'invalid_fields', fields });
    const passwordHash = await hashPassword(password as string);
    const customerId = randomUUID();
    const created = await withServerChain(repo, storeId, now, async (append) => {
      const ok = await repo.createCustomer({
        storeId,
        customerId,
        displayName: displayName!,
        phone: phone ?? null,
        email: email!,
        passwordHash,
        consentAt: now(),
        createdAt: now(),
        erasedAt: null,
      });
      if (ok)
        await append([{ type: 'customer.registered', actor: 'system', payload: { customerId } }]);
      return ok;
    });
    // Generic: it does not say that the address already has an account.
    if (!created) return reply.code(409).send({ error: 'signup_failed' });
    return reply.code(201).send(await openSession(req, reply, storeId, customerId));
  });

  app.post<{ Body: unknown }>('/v1/public/sessions', publicRoute('signin'), async (req, reply) => {
    const storeId = await storeOf(reply);
    if (!storeId) return reply;
    const body = isObj(req.body) ? req.body : {};
    const email = str(body.email, EMAIL)?.toLowerCase();
    const { password } = body;
    if (!email || typeof password !== 'string' || password.length > PASSWORD_MAX_LENGTH)
      return reply.code(401).send({ error: 'invalid_credentials' });
    const key = sha256Hex(`${storeId}#${email}`);
    const wait = emailFailures.retryAfterMs(key, now());
    if (wait > 0) return tooMany(reply, wait);
    const customer = await repo.findCustomerByEmail(storeId, email);
    if (!(await verifyPassword(password, customer?.passwordHash ?? null))) {
      emailFailures.fail(key, now());
      return reply.code(401).send({ error: 'invalid_credentials' });
    }
    emailFailures.succeed(key);
    return openSession(req, reply, storeId, customer!.customerId);
  });

  app.delete('/v1/public/sessions/current', publicRoute(), async (req, reply) => {
    const storeId = await storeOf(reply);
    if (!storeId) return reply;
    const s = await signedIn(req, reply, storeId);
    if (!s) return reply;
    await repo.revokeSession(s.tokenHash, now());
    return reply.header('set-cookie', cookie('', 0)).code(204).send();
  });

  app.get('/v1/public/me', publicRoute('read'), async (req, reply) => {
    const storeId = await storeOf(reply);
    if (!storeId) return reply;
    const s = await signedIn(req, reply, storeId);
    if (!s) return reply;
    const profile: CustomerProfile = {
      customerId: s.customer.customerId,
      displayName: s.customer.displayName ?? '',
      email: s.customer.email ?? '',
      phone: s.customer.phone,
    };
    return profile;
  });

  app.get('/v1/public/me/orders', publicRoute('read'), async (req, reply) => {
    const storeId = await storeOf(reply);
    if (!storeId) return reply;
    const s = await signedIn(req, reply, storeId);
    if (!s) return reply;
    const { orders } = await view(storeId);
    const own = orders.filter((o) => o.customer.customerId === s.customer.customerId).reverse();
    return { orders: await Promise.all(own.map((o) => publicOrder(storeId, o))) };
  });

  // A wrong current password answers 403, not 401: the session stays valid.
  app.post<{ Body: unknown }>(
    '/v1/public/me/password',
    publicRoute('signin'),
    async (req, reply) => {
      const storeId = await storeOf(reply);
      if (!storeId) return reply;
      const s = await signedIn(req, reply, storeId);
      if (!s) return reply;
      const body = isObj(req.body) ? req.body : {};
      const { currentPassword, newPassword } = body;
      const fields = [
        ...(typeof currentPassword === 'string' && currentPassword.length <= PASSWORD_MAX_LENGTH
          ? []
          : ['currentPassword']),
        ...(typeof newPassword === 'string' &&
        newPassword.length >= PASSWORD_MIN_LENGTH &&
        newPassword.length <= PASSWORD_MAX_LENGTH
          ? []
          : ['newPassword']),
      ];
      if (fields.length > 0) return reply.code(400).send({ error: 'invalid_fields', fields });
      const { customerId, passwordHash } = s.customer;
      const key = sha256Hex(`${storeId}#${customerId}`);
      const wait = passwordFailures.retryAfterMs(key, now());
      if (wait > 0) return tooMany(reply, wait);
      if (!(await verifyPassword(currentPassword as string, passwordHash))) {
        passwordFailures.fail(key, now());
        return reply.code(403).send({ error: 'invalid_credentials' });
      }
      passwordFailures.succeed(key);
      await repo.setPasswordHash(storeId, customerId, await hashPassword(newPassword as string));
      await repo.revokeSessions(storeId, customerId, now(), s.tokenHash);
      return reply.code(204).send();
    },
  );

  app.post('/v1/public/me/erase', publicRoute(), async (req, reply) => {
    const storeId = await storeOf(reply);
    if (!storeId) return reply;
    const s = await signedIn(req, reply, storeId);
    if (!s) return reply;
    const { customerId } = s.customer;
    await withServerChain(repo, storeId, now, (append) =>
      eraseAccount(repo, append, storeId, customerId, now()),
    );
    return reply.header('set-cookie', cookie('', 0)).code(204).send();
  });

  /* ------------------------------ public: orders ------------------------------ */

  app.post<{ Body: unknown }>('/v1/public/orders', publicRoute('order'), async (req, reply) => {
    const storeId = await storeOf(reply);
    if (!storeId) return reply;
    const account = await session(req, reply, storeId);
    if (account === null) return reply;
    const body = req.body;
    const invalid = (errors: PublicOrderErrorResponse['errors']) =>
      reply.code(400).send({ error: 'invalid_order', errors } satisfies PublicOrderErrorResponse);
    if (!isObj(body)) return invalid([{ code: 'invalid_request' }]);

    let guest: { name: string; phone: string } | undefined;
    if (!account) {
      const name = str(body.name, NAME);
      const phone = str(body.phone, PHONE);
      const fields = [
        ...(name ? [] : ['name']),
        ...(phone ? [] : ['phone']),
        ...(body.consent === true ? [] : ['consent']),
      ];
      if (fields.length > 0) return reply.code(400).send({ error: 'invalid_fields', fields });
      guest = { name: name!, phone: phone! };
    }
    const rawKey = req.headers['idempotency-key'];
    if (rawKey !== undefined && (typeof rawKey !== 'string' || !IDEMPOTENCY_KEY.test(rawKey)))
      return reply.code(400).send({ error: 'invalid_idempotency_key' });
    const customerId = account?.customer.customerId ?? null;
    const idemHash = rawKey === undefined ? null : sha256Hex(rawKey);
    // Order content only: no personal value goes into the hash.
    const requestHash = createHash('sha256')
      .update(JSON.stringify([body.lines, body.slot]) ?? '')
      .digest('hex');

    const outcome = await withServerChain(repo, storeId, now, async (append) => {
      const v = await view(storeId);
      const previous = idemHash ? await repo.findOrderContactByKey(storeId, idemHash) : undefined;
      if (previous) {
        const sameRequester = guest
          ? previous.customerId === null &&
            previous.guestName === guest.name &&
            previous.guestPhone === guest.phone
          : previous.customerId === customerId;
        if (!sameRequester || previous.requestHash !== requestHash)
          return { kind: 'conflict' } as const;
        const done = v.orders.find((o) => o.id === previous.orderId);
        if (done) return { kind: 'replay', orderId: done.id, number: done.number } as const;
        // The contact was saved but the event was not: place it now under the same id.
      }
      const offers = offerLines(body, v.offerIds);
      if (offers.length > 0) return { kind: 'errors', errors: offers } as const;
      const checked = validateOrderRequest(body, v.storefront, v.nowIso, v.storefront.ordering);
      if (!checked.ok) return { kind: 'errors', errors: checked.errors } as const;
      const priced = priceOrder(checked.value.lines, v.storefront);
      if (!priced.ok) return { kind: 'errors', errors: [{ code: priced.error }] } as const;

      const orderId = previous?.orderId ?? randomUUID();
      const active = new Set(
        v.orders
          .filter((o) => o.status !== 'collected' && o.status !== 'cancelled')
          .map((o) => o.number),
      );
      const number = randomOrderNumber(
        (max) => randomInt(max),
        (n) => active.has(n),
      );
      if (!previous) {
        await repo.saveOrderContact({
          storeId,
          orderId,
          customerId,
          guestName: guest?.name ?? null,
          guestPhone: guest?.phone ?? null,
          consentAt: account ? account.customer.consentAt : now(),
          createdAt: now(),
          erasedAt: null,
          idemHash,
          requestHash,
        });
      }
      await append([
        {
          type: 'order.placed',
          actor: 'system',
          payload: {
            orderId,
            number,
            customerId: customerId ?? guestCustomerId(orderId),
            slot: checked.value.slot,
            lines: priced.value.lines,
            estimatedTotalMicros: priced.value.estimatedTotalMicros,
          },
        },
      ]);
      return { kind: 'placed', orderId, number } as const;
    });

    if (outcome.kind === 'errors') return invalid([...outcome.errors]);
    if (outcome.kind === 'conflict') return reply.code(409).send({ error: 'idempotency_conflict' });
    const { orderId, number } = outcome;
    if (outcome.kind === 'placed') storefront.projections.markDirty(storeId);
    const placed: PublicOrderPlaced = {
      orderId,
      orderNumber: number,
      statusToken: await statusToken(storeId, orderId),
    };
    return reply.code(outcome.kind === 'replay' ? 200 : 201).send(placed);
  });

  app.get<{ Params: { orderNumber: string }; Querystring: { token?: unknown } }>(
    '/v1/public/orders/:orderNumber',
    publicRoute('read'),
    async (req, reply) => {
      const storeId = await storeOf(reply);
      if (!storeId) return reply;
      const { token } = req.query;
      const { orderNumber } = req.params;
      if (typeof token === 'string' && isOrderNumber(orderNumber)) {
        const { orders } = await view(storeId);
        for (const o of orders.filter((x) => x.number === orderNumber)) {
          if (safeEqual(token, await statusToken(storeId, o.id))) return publicOrder(storeId, o);
        }
      }
      return reply.code(404).send({ error: 'order_not_found' });
    },
  );

  app.post<{ Params: { id: string }; Body: unknown }>(
    '/v1/public/orders/:id/cancel',
    publicRoute('read'),
    async (req, reply) => {
      const storeId = await storeOf(reply);
      if (!storeId) return reply;
      const orderId = req.params.id;
      // The account that placed it, or the holder of its status token (guests).
      const token = isObj(req.body) && typeof req.body.token === 'string' ? req.body.token : null;
      const byToken =
        token !== null && ID.test(orderId) && safeEqual(token, await statusToken(storeId, orderId));
      let customerId: string | undefined;
      if (!byToken) {
        const s = await signedIn(req, reply, storeId);
        if (!s) return reply;
        customerId = s.customer.customerId;
      }
      const result = await withServerChain(repo, storeId, now, async (append) => {
        const order = (await view(storeId)).orders.find((o) => o.id === orderId);
        if (!order || (!byToken && order.customer.customerId !== customerId)) return 'not_found';
        if (order.status === 'cancelled') return 'done';
        if (!orderStateMachine(order.status, 'cancel', 'customer').ok) return 'not_cancellable';
        await append([
          {
            type: 'order.cancelled',
            actor: 'system',
            payload: { orderId, by: 'customer', reason: 'customer_request' },
          },
        ]);
        return 'done';
      });
      if (result === 'not_found') return reply.code(404).send({ error: 'order_not_found' });
      if (result === 'not_cancellable') return reply.code(409).send({ error: 'not_cancellable' });
      const order = (await view(storeId)).orders.find((o) => o.id === orderId)!;
      return publicOrder(storeId, order);
    },
  );

  // RGPD, guests: the holder of the status token erases the contact of a finished order.
  app.post<{ Params: { orderNumber: string }; Querystring: { token?: unknown } }>(
    '/v1/public/orders/:orderNumber/erase',
    publicRoute('read'),
    async (req, reply) => {
      const storeId = await storeOf(reply);
      if (!storeId) return reply;
      const { token } = req.query;
      const { orderNumber } = req.params;
      const result = await withServerChain(repo, storeId, now, async (append) => {
        if (typeof token !== 'string' || !isOrderNumber(orderNumber)) return 'order_not_found';
        let order: Order | undefined;
        for (const o of (await view(storeId)).orders.filter((x) => x.number === orderNumber))
          if (safeEqual(token, await statusToken(storeId, o.id))) order = o;
        if (!order) return 'order_not_found';
        const [contact] = await repo.orderContacts(storeId, [order.id]);
        // An account order is erased with the account (`/v1/public/me/erase`).
        if (!contact || contact.customerId !== null) return 'not_guest_order';
        if (contact.erasedAt !== null) return 'done';
        if (order.status !== 'collected' && order.status !== 'cancelled') return 'order_open';
        await eraseGuestOrder(repo, append, storeId, order.id, now());
        return 'done';
      });
      if (result === 'done') return reply.code(204).send();
      return reply.code(result === 'order_not_found' ? 404 : 409).send({ error: result });
    },
  );

  /* ------------------------------ device routes ------------------------------ */

  /** A paired manager or register token; static and mobile tokens are refused. */
  async function device(
    req: FastifyRequest,
    reply: FastifyReply,
    roles: readonly string[],
  ): Promise<DeviceIdentity | undefined> {
    reply.header('cache-control', 'no-store');
    const identity = await opts.identify(req);
    if (!identity) {
      void reply.code(401).header('www-authenticate', 'Bearer').send({ error: 'unauthorized' });
      return undefined;
    }
    if (!identity.role || !roles.includes(identity.role)) {
      void reply.code(403).send({ error: 'forbidden' });
      return undefined;
    }
    return identity;
  }

  app.get<{ Querystring: { ids?: unknown } }>('/v1/orders/contacts', async (req, reply) => {
    const identity = await device(req, reply, ['manager', 'register']);
    if (!identity) return reply;
    const ids = typeof req.query.ids === 'string' ? [...new Set(req.query.ids.split(','))] : [];
    if (ids.length === 0 || ids.length > 100 || !ids.every((id) => ID.test(id)))
      return reply.code(400).send({ error: 'invalid_ids' });
    const contacts: OrderContact[] = await Promise.all(
      (await repo.orderContacts(identity.storeId, ids)).map(async (c) => {
        const account = c.customerId
          ? await repo.findCustomer(identity.storeId, c.customerId)
          : undefined;
        return {
          orderId: c.orderId,
          customerId: c.customerId,
          displayName: c.customerId ? (account?.displayName ?? null) : c.guestName,
          phone: c.customerId ? (account?.phone ?? null) : c.guestPhone,
          erased: c.erasedAt !== null || (account?.erasedAt ?? null) !== null,
        };
      }),
    );
    return { contacts };
  });

  app.post<{ Params: { id: string } }>('/v1/customers/:id/password-reset', async (req, reply) => {
    const identity = await device(req, reply, ['manager']);
    if (!identity) return reply;
    const customer = ID.test(req.params.id)
      ? await repo.findCustomer(identity.storeId, req.params.id)
      : undefined;
    if (!customer || customer.erasedAt !== null)
      return reply.code(404).send({ error: 'unknown_customer' });
    const password = temporaryPassword();
    await repo.setPasswordHash(identity.storeId, customer.customerId, await hashPassword(password));
    await repo.revokeSessions(identity.storeId, customer.customerId, now());
    return { temporaryPassword: password };
  });
}

/** Baskets and other offers cannot be ordered in M9: a clear code per offending line. */
function offerLines(body: Body, offerIds: Set<string>): PublicOrderErrorResponse['errors'] {
  const errors: PublicOrderErrorResponse['errors'] = [];
  if (body.offerId !== undefined || body.offers !== undefined)
    errors.push({ code: 'offer_not_orderable' });
  if (Array.isArray(body.lines))
    body.lines.forEach((l: unknown, lineIndex) => {
      if (
        isObj(l) &&
        (l.offerId !== undefined || (typeof l.productId === 'string' && offerIds.has(l.productId)))
      )
        errors.push({ code: 'offer_not_orderable', lineIndex });
    });
  return errors;
}
