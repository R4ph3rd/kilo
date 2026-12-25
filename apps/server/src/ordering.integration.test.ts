// K-PLT-132: click and collect end to end. A real till (`@kilo/db`) publishes and syncs, the
// public API takes guest and account orders, the till handles them and sells the pickup ticket;
// then erasure, the chain audit and a scan proving no personal value ever reached the event log.
import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  ORDER_SETTINGS_KEY,
  WebCryptoSigner,
  type KiloEvent,
  type PublicOrder,
  type PublicOrderList,
} from '@kilo/core';
import {
  createKilo,
  InProcessTransport,
  MemoryEventStore,
  SyncEngine,
} from '../../../packages/db/src/index';
import { catalogueEvents } from '../../../packages/db/src/kilo/test-util';
import { buildApp } from './app';
import { loadServerKey } from './archive';
import { parseBackup, restoreMemory, serializeBackup, snapshotMemory } from './backup-format';
import { purgeExpiredPersonalData } from './erasure';
import { snapshotPostgres } from './backup';
import { PostgresRepository } from './postgres-repository';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository';
import { restorePostgres } from './restore';
import { SERVER_DEVICE_ID } from './server-events';
import { describeRepos, newPostgresRepository, newRepo, TEST_DATABASE_URL } from './test-support';

const STORE = 'S';
const HOST = 'kilo.example';
const ORIGIN = `https://${HOST}`;
const PAST = '2026-03-01T00:00:00.000Z';
/** Tuesday 2026-03-10, 09:00 in Paris. */
const NOW = Date.UTC(2026, 2, 10, 8, 0, 0);

/** Every value that identifies a person in this scenario. */
const PERSONAL = [
  'Zoé Lambert-Test',
  'zoe.lambert.test@example.org',
  '+33 6 00 00 00 01',
  'Invité Fictif',
  '+33 6 00 00 00 02',
  'motdepasse-test-1234',
];
const [ACCOUNT_NAME, ACCOUNT_EMAIL, ACCOUNT_PHONE, GUEST_NAME, GUEST_PHONE, PASSWORD] = PERSONAL;

type App = ReturnType<typeof buildApp>;

async function deviceToken(app: App, deviceId: string, role = 'manager'): Promise<string> {
  const code = (
    await app.inject({
      method: 'POST',
      url: '/admin/pairing-codes',
      headers: { authorization: 'Bearer adm' },
      payload: { storeId: STORE, deviceId, role },
    })
  ).json() as { code: string };
  const res = await app.inject({ method: 'POST', url: '/pair', payload: { code: code.code } });
  expect(res.statusCode).toBe(200);
  return (res.json() as { token: string }).token;
}

async function world(repo: ServerEventRepository) {
  const clock = { now: NOW };
  const app = buildApp({
    repository: repo,
    adminToken: 'adm',
    now: () => clock.now,
    storeDir: null,
    storefrontOrigins: ['https://boutique.example'],
  });
  const token = await deviceToken(app, 'A');
  let tick = NOW - 3600_000;
  const stamp = () => new Date((tick += 1000)).toISOString();
  const store = new MemoryEventStore({ storeId: STORE, deviceId: 'A', now: stamp });
  const engine = new SyncEngine({
    store,
    transport: new InProcessTransport(app, token),
    storeId: STORE,
    deviceId: 'A',
    intervalMs: 1000,
  });
  const sync = async () => {
    const s = await engine.syncNow();
    expect(s.error).toBeUndefined();
    expect(s.rejected ?? 0).toBe(0);
  };
  const kilo = createKilo({
    store,
    clock: () => new Date(clock.now).toISOString(),
    actor: 'u1',
    role: 'manager',
    deviceId: 'A',
    signer: await WebCryptoSigner.generate(),
  });
  await store.appendMany(
    catalogueEvents({
      products: [
        { id: 'tom', kind: 'produce', unit: 'kg', vatBps: 550, name: 'Tomates' },
        { id: 'len', kind: 'packaged', unit: 'piece', vatBps: 550, name: 'Lentilles' },
      ],
      lots: [
        { id: 'l1', productId: 'tom', expiry: '2026-03-20', receivedAt: PAST, qty: 9000 },
        { id: 'l2', productId: 'len', expiry: '2026-09-01', receivedAt: PAST, qty: 20_000 },
      ],
      prices: [
        { id: 's1', productId: 'tom', unitPriceMicros: 4_000_000, from: PAST },
        { id: 's2', productId: 'len', unitPriceMicros: 2_000_000, from: PAST },
      ],
    }),
  );
  await kilo.saveProductOnline({ productId: 'tom', published: true });
  await kilo.saveProductOnline({ productId: 'len', published: true });
  const promo = await kilo.saveOffer({
    kind: 'percent',
    title: 'Lentilles -10 %',
    productIds: ['len'],
    percentBps: 1000,
    validFrom: PAST,
    validTo: '2026-12-31T00:00:00.000Z',
  });
  const basket = await kilo.saveOffer({
    kind: 'basket',
    title: 'Panier',
    items: [{ productId: 'len', quantity: 1000 }],
    priceTtcMicros: 1_500_000,
    validFrom: PAST,
    validTo: '2026-12-31T00:00:00.000Z',
  });
  const openingHours = Object.fromEntries(
    Array.from({ length: 7 }, (_, d) => [String(d), ['09:00', '19:00'] as [string, string]]),
  );
  await kilo.saveOrderSettings({
    enabled: true,
    slotMinutes: 30,
    minPrepMinutes: 120,
    maxDaysAhead: 2,
    openingHours,
  });
  await sync();
  return { app, repo, clock, kilo, store, sync, token, promo, basket };
}

type World = Awaited<ReturnType<typeof world>>;

/** A browser on the store's own origin (cookie) or elsewhere (bearer). */
const inject = (
  app: App,
  method: 'GET' | 'POST' | 'DELETE',
  url: string,
  opts: {
    payload?: object;
    headers?: Record<string, string>;
    ip?: string;
  } = {},
) =>
  app.inject({
    method,
    url,
    headers: { host: HOST, ...opts.headers },
    remoteAddress: opts.ip ?? '10.0.0.1',
    ...(opts.payload ? { payload: opts.payload } : {}),
  });

async function firstSlot(app: App): Promise<{ start: string; end: string }> {
  const res = await inject(app, 'GET', '/v1/public/ordering');
  return (res.json() as { slots: { start: string; end: string }[] }).slots[0]!;
}

const LINES = [
  { productId: 'tom', kind: 'weight', quantity: 500 },
  { productId: 'len', kind: 'unit', quantity: 2000 },
];

const guestOrder = (slot: object) => ({
  lines: LINES,
  slot,
  name: GUEST_NAME,
  phone: GUEST_PHONE,
  consent: true,
});

const signUp = {
  email: ACCOUNT_EMAIL!.toUpperCase(),
  password: PASSWORD,
  displayName: ACCOUNT_NAME,
  phone: ACCOUNT_PHONE,
  consent: true,
};

async function allEvents(repo: ServerEventRepository): Promise<KiloEvent[]> {
  return [...(await repo.byDevice(STORE)).values()].flat();
}

function expectNoPersonalData(events: KiloEvent[]): void {
  const text = JSON.stringify(events);
  for (const value of PERSONAL) expect(text).not.toContain(value);
  expect(text.toLowerCase()).not.toContain(ACCOUNT_EMAIL);
}

async function auditOk(w: World): Promise<void> {
  const res = await inject(w.app, 'GET', `/admin/stores/${STORE}/audit`, {
    headers: { authorization: 'Bearer adm' },
  });
  const audit = res.json() as { ok: boolean; items: { severity: string; message: string }[] };
  expect(audit.items.filter((i) => i.severity === 'blocking')).toEqual([]);
  expect(audit.ok).toBe(true);
  const verify = await inject(w.app, 'GET', `/v1/stores/${STORE}/verify`, {
    headers: { authorization: `Bearer ${w.token}` },
  });
  expect((verify.json() as { ok: boolean }).ok).toBe(true);
}

describeRepos('click and collect', () => {
  it('takes guest and account orders through to the pickup ticket, then erases', async () => {
    const w = await world(await newRepo());
    const { app, kilo, sync } = w;

    const info = (await inject(app, 'GET', '/v1/public/ordering')).json() as {
      enabled: boolean;
      slots: { start: string }[];
      settings: { slotMinutes: number };
    };
    expect(info.enabled).toBe(true);
    expect(info.settings.slotMinutes).toBe(30);
    expect(info).toMatchObject({ retentionMonths: 24 });
    // 09:00 Paris + 2 h of preparation.
    expect(info.slots[0]!.start).toBe('2026-03-10T10:00:00.000Z');
    const slot = await firstSlot(app);

    // Guest order, idempotent under its key.
    const key = { 'idempotency-key': 'guest-key-000000000001' };
    const placed = await inject(app, 'POST', '/v1/public/orders', {
      payload: guestOrder(slot),
      headers: key,
    });
    expect(placed.statusCode).toBe(201);
    const guest = placed.json() as { orderId: string; orderNumber: string; statusToken: string };
    expect(guest.orderNumber).toMatch(/^K-\d{4}$/);
    const replay = await inject(app, 'POST', '/v1/public/orders', {
      payload: guestOrder(slot),
      headers: key,
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.json()).toEqual(guest);
    const other = await inject(app, 'POST', '/v1/public/orders', {
      payload: { ...guestOrder(slot), lines: [LINES[1]] },
      headers: key,
    });
    expect(other.statusCode).toBe(409);
    expect((await allEvents(w.repo)).filter((e) => e.type === 'order.placed')).toHaveLength(1);

    // Status: the token is required.
    const status = await inject(
      app,
      'GET',
      `/v1/public/orders/${guest.orderNumber}?token=${guest.statusToken}`,
    );
    expect(status.statusCode).toBe(200);
    expect(status.json()).toMatchObject({
      status: 'placed',
      cancellable: true,
      // 500 g at 4.00 EUR/kg + 2 x 1.80 (promo).
      estimatedTotalMicros: 5_600_000,
    });
    expect(status.body).not.toContain(GUEST_NAME);
    const placedOnly = status.json() as PublicOrder;
    expect(placedOnly.guest).toBe(true);
    expect(placedOnly.times).toEqual({ placed: placedOnly.placedAt });
    for (const url of [
      `/v1/public/orders/${guest.orderNumber}?token=nope`,
      `/v1/public/orders/${guest.orderNumber}`,
      `/v1/public/orders/K-0000?token=${guest.statusToken}`,
    ])
      expect((await inject(app, 'GET', url)).statusCode).toBe(404);

    // Account: same origin gets an httpOnly cookie, no token in the body.
    const signedUp = await inject(app, 'POST', '/v1/public/customers', {
      payload: signUp,
      headers: { origin: ORIGIN },
    });
    expect(signedUp.statusCode).toBe(201);
    expect(signedUp.json()).toMatchObject({ transport: 'cookie' });
    expect(signedUp.json()).not.toHaveProperty('token');
    const setCookie = String(signedUp.headers['set-cookie']);
    expect(setCookie).toMatch(/HttpOnly; Secure; SameSite=Lax/);
    const cookie = setCookie.split(';')[0]!;
    const { customerId } = signedUp.json() as { customerId: string };
    expect((await inject(app, 'POST', '/v1/public/customers', { payload: signUp })).json()).toEqual(
      {
        error: 'signup_failed',
      },
    );

    // Another origin signs in with a bearer token; a wrong password says nothing.
    const bad = await inject(app, 'POST', '/v1/public/sessions', {
      payload: { email: ACCOUNT_EMAIL, password: 'wrong-password-x' },
    });
    const unknown = await inject(app, 'POST', '/v1/public/sessions', {
      payload: { email: 'nobody@example.org', password: 'wrong-password-x' },
    });
    expect([bad.statusCode, unknown.statusCode]).toEqual([401, 401]);
    expect(bad.body).toBe(unknown.body);
    const signedIn = await inject(app, 'POST', '/v1/public/sessions', {
      payload: { email: ACCOUNT_EMAIL, password: PASSWORD },
      headers: { origin: 'https://boutique.example' },
    });
    const session = signedIn.json() as { transport: string; token: string };
    expect(session.transport).toBe('bearer');
    const bearer = { authorization: `Bearer ${session.token}` };

    // Cookie writes need our own origin (CSRF).
    const account = { lines: LINES, slot };
    const foreign: Record<string, string>[] = [
      { cookie },
      { cookie, origin: 'https://evil.example' },
    ];
    for (const headers of foreign) {
      const res = await inject(app, 'POST', '/v1/public/orders', { payload: account, headers });
      expect(res.statusCode).toBe(403);
    }
    const ordered = await inject(app, 'POST', '/v1/public/orders', {
      payload: account,
      headers: { cookie, origin: ORIGIN },
    });
    expect(ordered.statusCode).toBe(201);
    const mine = ordered.json() as { orderId: string; orderNumber: string };
    const second = (
      await inject(app, 'POST', '/v1/public/orders', { payload: account, headers: bearer })
    ).json() as { orderId: string };

    expect((await inject(app, 'GET', '/v1/public/me', { headers: { cookie } })).json()).toEqual({
      customerId,
      displayName: ACCOUNT_NAME,
      email: ACCOUNT_EMAIL,
      phone: ACCOUNT_PHONE,
    });
    const history = (
      await inject(app, 'GET', '/v1/public/me/orders', { headers: bearer })
    ).json() as { orders: { orderId: string }[] };
    expect(history.orders.map((o) => o.orderId).sort()).toEqual(
      [mine.orderId, second.orderId].sort(),
    );

    // Cancellation by the customer while placed.
    const cancelled = await inject(app, 'POST', `/v1/public/orders/${second.orderId}/cancel`, {
      headers: bearer,
    });
    expect(cancelled.json()).toMatchObject({ status: 'cancelled', cancelledBy: 'customer' });
    const notMine = await inject(app, 'POST', `/v1/public/orders/${guest.orderId}/cancel`, {
      headers: bearer,
    });
    expect(notMine.statusCode).toBe(404);

    // The till pulls the orders (server chain) and handles them, offline then synced.
    await sync();
    expect((await kilo.queries.orders({ status: 'placed' })).map((o) => o.id).sort()).toEqual(
      [guest.orderId, mine.orderId].sort(),
    );
    expect((await kilo.queries.order(second.orderId))!.status).toBe('cancelled');
    await kilo.acceptOrder(mine.orderId);
    await kilo.acceptOrder(guest.orderId);
    await kilo.markLineUnavailable(guest.orderId, 0);
    await kilo.markOrderReady(mine.orderId);
    await kilo.cancelOrder(guest.orderId, 'out_of_stock');
    await sync();
    const tooLate = await inject(app, 'POST', `/v1/public/orders/${mine.orderId}/cancel`, {
      headers: bearer,
    });
    expect(tooLate.statusCode).toBe(409);

    // The till fetches the contacts (never stored on the device).
    const contacts = await inject(
      app,
      'GET',
      `/v1/orders/contacts?ids=${mine.orderId},${guest.orderId},unknown`,
      { headers: { authorization: `Bearer ${w.token}` } },
    );
    expect(contacts.json()).toEqual({
      contacts: expect.arrayContaining([
        {
          orderId: mine.orderId,
          customerId,
          displayName: ACCOUNT_NAME,
          phone: ACCOUNT_PHONE,
          erased: false,
        },
        {
          orderId: guest.orderId,
          customerId: null,
          displayName: GUEST_NAME,
          phone: GUEST_PHONE,
          erased: false,
        },
      ]),
    });
    const mobile = await deviceToken(app, 'mob', 'mobile');
    for (const authorization of [undefined, `Bearer ${mobile}`, bearer.authorization]) {
      const res = await inject(app, 'GET', `/v1/orders/contacts?ids=${mine.orderId}`, {
        ...(authorization ? { headers: { authorization } } : {}),
      });
      expect([401, 403]).toContain(res.statusCode);
    }

    // Pickup: weighed at the till, frozen promo price on the piece line (D3, D11).
    const draft = (await kilo.queries.orderTillDraft(mine.orderId))!;
    const piece = draft.lines.find((l) => l.productId === 'len')!;
    expect(piece.orderPrice).toMatchObject({ unitPriceTtcMicros: 1_800_000 });
    const sold = await kilo.completeSale({
      lines: [
        { kind: 'weight', productId: 'tom', grossGrams: 512 },
        { kind: 'unit', productId: 'len', quantityMilli: 2000, orderPrice: piece.orderPrice! },
      ],
      payments: [{ method: 'card', amountMicros: 5_650_000 }],
    });
    // 512 g x 4.00 = 2.05 (half up to the cent) + 2 x 1.80.
    expect(sold.sale.totalMicros).toBe(5_650_000);
    await kilo.collectOrder(mine.orderId, sold.sale.id);
    await sync();
    const done = await inject(app, 'GET', '/v1/public/me/orders', { headers: bearer });
    expect(
      (done.json() as { orders: { orderId: string; status: string }[] }).orders.find(
        (o) => o.orderId === mine.orderId,
      )!.status,
    ).toBe('collected');

    // Times come from the order events; the account orders are not guest orders.
    const eventAt = async (type: KiloEvent['type'], orderId: string) =>
      (await allEvents(w.repo)).find(
        (e) => e.type === type && (e.payload as { orderId: string }).orderId === orderId,
      )!.at;
    const listed = (done.json() as PublicOrderList).orders;
    expect(listed.map((o) => o.guest)).toEqual([false, false]);
    expect(listed.find((o) => o.orderId === mine.orderId)!.times).toEqual({
      placed: await eventAt('order.placed', mine.orderId),
      accepted: await eventAt('order.accepted', mine.orderId),
      ready: await eventAt('order.ready', mine.orderId),
      collected: await eventAt('order.collected', mine.orderId),
    });
    expect(listed.find((o) => o.orderId === second.orderId)!.times).toEqual({
      placed: await eventAt('order.placed', second.orderId),
      cancelled: await eventAt('order.cancelled', second.orderId),
    });
    const guestDone = (
      await inject(app, 'GET', `/v1/public/orders/${guest.orderNumber}?token=${guest.statusToken}`)
    ).json() as PublicOrder;
    expect(guestDone.guest).toBe(true);
    expect(guestDone.times).toEqual({
      placed: await eventAt('order.placed', guest.orderId),
      accepted: await eventAt('order.accepted', guest.orderId),
      cancelled: await eventAt('order.cancelled', guest.orderId),
    });

    // Password reset at the till (manager only), old sessions revoked.
    const register = await deviceToken(app, 'R', 'register');
    const refused = await inject(app, 'POST', `/v1/customers/${customerId}/password-reset`, {
      headers: { authorization: `Bearer ${register}` },
    });
    expect(refused.statusCode).toBe(403);
    const reset = await inject(app, 'POST', `/v1/customers/${customerId}/password-reset`, {
      headers: { authorization: `Bearer ${w.token}` },
    });
    const { temporaryPassword } = reset.json() as { temporaryPassword: string };
    expect(temporaryPassword.length).toBeGreaterThanOrEqual(10);
    expect((await inject(app, 'GET', '/v1/public/me', { headers: bearer })).statusCode).toBe(401);
    const again = await inject(app, 'POST', '/v1/public/sessions', {
      payload: { email: ACCOUNT_EMAIL, password: temporaryPassword },
    });
    const fresh = { authorization: `Bearer ${(again.json() as { token: string }).token}` };

    // Backup and restore keep accounts and contacts.
    await checkBackup(w);

    // RGPD erasure.
    const erased = await inject(app, 'POST', '/v1/public/me/erase', { headers: fresh });
    expect(erased.statusCode).toBe(204);
    expect((await inject(app, 'GET', '/v1/public/me', { headers: fresh })).statusCode).toBe(401);
    const gone = await inject(app, 'POST', '/v1/public/sessions', {
      payload: { email: ACCOUNT_EMAIL, password: temporaryPassword },
    });
    expect(gone.statusCode).toBe(401);
    expect(await w.repo.findCustomer(STORE, customerId)).toMatchObject({
      displayName: null,
      phone: null,
      email: null,
      passwordHash: null,
    });
    const after = await inject(app, 'GET', `/v1/orders/contacts?ids=${mine.orderId}`, {
      headers: { authorization: `Bearer ${w.token}` },
    });
    expect(after.json()).toEqual({
      contacts: [
        { orderId: mine.orderId, customerId, displayName: null, phone: null, erased: true },
      ],
    });
    // The order stays, anonymised.
    await sync();
    expect((await kilo.queries.order(mine.orderId))!.status).toBe('collected');

    const events = await allEvents(w.repo);
    const server = events.filter((e) => e.deviceId === SERVER_DEVICE_ID);
    expect(server.map((e) => e.type)).toEqual([
      'order.placed',
      'customer.registered',
      'order.placed',
      'order.placed',
      'order.cancelled',
      'customer.erased',
    ]);
    expectNoPersonalData(events);
    expectNoPersonalData(await w.store.all());
    await auditOk(w);
    expect(await kilo.auditChain()).toMatchObject({ ok: true });
  });

  it('refuses offers, bad input and forged server events, and limits abuse', async () => {
    const w = await world(await newRepo());
    const { app } = w;
    const slot = await firstSlot(app);
    const errorsOf = async (payload: object, ip: string) => {
      const res = await inject(app, 'POST', '/v1/public/orders', { payload, ip });
      expect(res.statusCode).toBe(400);
      return res.json() as { error: string; errors?: { code: string }[]; fields?: string[] };
    };
    const offer = await errorsOf(
      {
        ...guestOrder(slot),
        lines: [{ productId: w.basket.id, kind: 'unit', quantity: 1000 }],
      },
      '10.1.0.1',
    );
    expect(offer.errors).toEqual([{ code: 'offer_not_orderable', lineIndex: 0 }]);
    const byField = await errorsOf({ ...guestOrder(slot), offerId: w.promo.id }, '10.1.0.1');
    expect(byField.errors).toEqual([{ code: 'offer_not_orderable' }]);
    expect(
      (await errorsOf({ ...guestOrder(slot), consent: false, phone: 'x' }, '10.1.0.1')).fields,
    ).toEqual(['phone', 'consent']);
    expect((await errorsOf(guestOrder({ start: PAST, end: PAST }), '10.1.0.1')).errors).toEqual([
      { code: 'slot_unavailable' },
    ]);

    const form = await app.inject({
      method: 'POST',
      url: '/v1/public/orders',
      headers: { 'content-type': 'text/plain' },
      payload: 'hello',
      remoteAddress: '10.1.0.2',
    });
    expect(form.statusCode).toBe(415);
    const big = await inject(app, 'POST', '/v1/public/orders', {
      payload: { ...guestOrder(slot), filler: 'x'.repeat(20_000) },
      ip: '10.1.0.2',
    });
    expect(big.statusCode).toBe(413);
    const weak = await inject(app, 'POST', '/v1/public/customers', {
      payload: { ...signUp, password: 'short', consent: false },
    });
    expect(weak.json()).toEqual({ error: 'invalid_fields', fields: ['password', 'consent'] });

    // Ten orders per address and window.
    for (let i = 0; i < 10; i++)
      await inject(app, 'POST', '/v1/public/orders', { payload: {}, ip: '10.2.0.1' });
    const limited = await inject(app, 'POST', '/v1/public/orders', {
      payload: guestOrder(slot),
      ip: '10.2.0.1',
    });
    expect(limited.statusCode).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);

    // Five wrong passwords lock the address, from any client, even with the right one.
    await inject(app, 'POST', '/v1/public/customers', { payload: signUp, ip: '10.3.0.1' });
    for (let i = 0; i < 5; i++)
      await inject(app, 'POST', '/v1/public/sessions', {
        payload: { email: ACCOUNT_EMAIL, password: 'wrong-password-x' },
        ip: `10.3.1.${i}`,
      });
    const locked = await inject(app, 'POST', '/v1/public/sessions', {
      payload: { email: ACCOUNT_EMAIL, password: PASSWORD },
      ip: '10.3.2.1',
    });
    expect(locked.statusCode).toBe(429);
    w.clock.now += 16 * 60_000;
    const unlocked = await inject(app, 'POST', '/v1/public/sessions', {
      payload: { email: ACCOUNT_EMAIL, password: PASSWORD },
      ip: '10.3.2.1',
    });
    expect(unlocked.statusCode).toBe(200);
    const signedOut = { authorization: `Bearer ${(unlocked.json() as { token: string }).token}` };
    const out = await inject(app, 'DELETE', '/v1/public/sessions/current', { headers: signedOut });
    expect(out.statusCode).toBe(204);
    expect((await inject(app, 'GET', '/v1/public/me', { headers: signedOut })).statusCode).toBe(
      401,
    );

    // A register cannot write what only the server writes, nor use the server's device id.
    const forged = await inject(app, 'POST', `/v1/stores/${STORE}/events`, {
      headers: { authorization: `Bearer ${w.token}` },
      payload: {
        deviceId: 'A',
        events: [{ type: 'customer.erased', payload: { customerId: 'x' } }],
      },
    });
    expect(forged.json()).toMatchObject({ reason: 'server only event type' });
    const reserved = await inject(app, 'POST', '/admin/pairing-codes', {
      headers: { authorization: 'Bearer adm' },
      payload: { storeId: STORE, deviceId: SERVER_DEVICE_ID },
    });
    expect(reserved.statusCode).toBe(400);
    await auditOk(w);
  });

  it('accepts the sample orders of a trial store from its register, nothing else', async () => {
    const w = await world(await newRepo());
    await w.sync();
    const push = async (events: unknown[]) =>
      (
        await inject(w.app, 'POST', `/v1/stores/${STORE}/events`, {
          headers: { authorization: `Bearer ${w.token}` },
          payload: { deviceId: 'A', events },
        })
      ).json() as { reason?: string };
    const sample = {
      type: 'order.placed',
      payload: { orderId: 'trial-1', customerId: 'trial-2' },
    };
    // Not a trial store yet.
    expect(await push([sample])).toMatchObject({ reason: 'server only event type' });

    await w.kilo.setSetting('store.trial', 'pilot:test:1');
    await w.sync();
    const order = await w.kilo.placeTrialOrder({
      number: 'K-9001',
      slot: { start: '2026-03-10T16:00:00.000Z', end: '2026-03-10T16:30:00.000Z' },
      lines: [
        {
          productId: 'len',
          kind: 'unit',
          quantity: 1000,
          priceSnapshot: {
            id: 's2',
            unitPriceTtcMicros: 2_000_000,
            listPriceTtcMicros: 2_000_000,
            vatBps: 550,
            label: 'Lentilles',
          },
        },
      ],
      estimatedTotalMicros: 2_000_000,
    });
    await w.kilo.cancelTrialOrderByCustomer(order.id);
    await w.sync();
    // Real order ids and customer events stay refused on a trial store.
    for (const forged of [
      { type: 'order.placed', payload: { orderId: 'o1', customerId: 'trial-2' } },
      { type: 'customer.erased', payload: { customerId: 'trial-2' } },
    ])
      expect(await push([sample, forged])).toMatchObject({ reason: 'server only event type' });
    await auditOk(w);
  });

  it('publishes the configured retention period', async () => {
    const w = await world(await newRepo());
    const app = buildApp({ repository: w.repo, storeDir: null, retentionMonths: 6 });
    expect((await inject(app, 'GET', '/v1/public/ordering')).json()).toMatchObject({
      retentionMonths: 6,
    });
  });

  it('takes no order while online orders are off', async () => {
    const w = await world(await newRepo());
    const slot = await firstSlot(w.app);
    const settings = await w.kilo.queries.orderSettings();
    await w.kilo.saveOrderSettings({ ...settings, enabled: false });
    expect((await w.kilo.state()).settings.get(ORDER_SETTINGS_KEY)).toContain('"enabled":false');
    await w.sync();
    expect((await inject(w.app, 'GET', '/v1/public/ordering')).json()).toMatchObject({
      enabled: false,
      slots: [],
    });
    const res = await inject(w.app, 'POST', '/v1/public/orders', { payload: guestOrder(slot) });
    expect(res.json()).toEqual({ error: 'invalid_order', errors: [{ code: 'orders_disabled' }] });
  });
});

async function checkBackup(w: World): Promise<void> {
  const postgres = w.repo instanceof PostgresRepository;
  const snapshot = postgres
    ? await snapshotPostgres((w.repo as PostgresRepository).rawPool)
    : await snapshotMemory(w.repo as MemoryServerEventRepository);
  const { manifest, snapshot: parsed } = parseBackup(serializeBackup(snapshot));
  expect(manifest.counts.customer_pii).toBe(1);
  expect(manifest.counts.order_contacts).toBe(3);
  let target: ServerEventRepository;
  if (postgres) {
    const repo = await newPostgresRepository();
    await restorePostgres(repo.rawPool, parsed);
    target = repo;
  } else {
    const repo = new MemoryServerEventRepository();
    await restoreMemory(repo, parsed);
    target = repo;
  }
  const account = await target.findCustomerByEmail(STORE, ACCOUNT_EMAIL!);
  expect(account).toMatchObject({ displayName: ACCOUNT_NAME, erasedAt: null });
}

describe.skipIf(!TEST_DATABASE_URL)('personal data tables [postgres]', () => {
  it('refuse deletion and truncation', async () => {
    const repo = await newPostgresRepository();
    await repo.createCustomer({
      storeId: STORE,
      customerId: 'c1',
      displayName: 'x',
      phone: null,
      email: 'x@example.org',
      passwordHash: null,
      consentAt: 1,
      createdAt: 1,
      erasedAt: null,
    });
    for (const table of ['customer_pii', 'customer_sessions', 'order_contacts']) {
      await expect(repo.rawPool.query(`TRUNCATE ${table}`)).rejects.toThrow(/append-only/);
    }
    await expect(repo.rawPool.query('DELETE FROM customer_pii')).rejects.toThrow(/append-only/);
  });

  it('are added to a populated database without touching it', async () => {
    const { mkdtemp, copyFile, readdir } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const pg = (await import('pg')).default;
    const { runMigrations, MIGRATIONS_DIR } = await import('./migrate');
    const schema = `t_mig_${Math.random().toString(16).slice(2, 10)}`;
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    const pool = new pg.Pool({
      connectionString: TEST_DATABASE_URL,
      options: `-c search_path=${schema}`,
    });
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      const dir = await mkdtemp(join(tmpdir(), 'kilo-mig-'));
      for (const f of await readdir(MIGRATIONS_DIR))
        if (f < '0008') await copyFile(new URL(f, MIGRATIONS_DIR), join(dir, f));
      await runMigrations(pool, dir);
      await pool.query(
        `INSERT INTO events VALUES ('S', 1, 'e1', 'A', 1, 'h', 'p', '{"type":"x"}')`,
      );
      expect((await runMigrations(pool)).applied).toEqual(['0008_customers.sql']);
      expect((await pool.query('SELECT * FROM events')).rowCount).toBe(1);
      expect((await pool.query('SELECT * FROM customer_pii')).rowCount).toBe(0);
    } finally {
      await pool.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.end();
    }
  });
});

/** Signs up from another origin, so the session is a bearer token. */
async function bearerSignUp(app: App, payload: object, ip = '10.0.0.1') {
  const res = await inject(app, 'POST', '/v1/public/customers', { payload, ip });
  expect(res.statusCode).toBe(201);
  const { customerId, token } = res.json() as { customerId: string; token: string };
  return { customerId, headers: { authorization: `Bearer ${token}` } };
}

async function guestPlace(app: App) {
  const res = await inject(app, 'POST', '/v1/public/orders', {
    payload: guestOrder(await firstSlot(app)),
  });
  expect(res.statusCode).toBe(201);
  return res.json() as { orderId: string; orderNumber: string; statusToken: string };
}

const erasedIds = async (repo: ServerEventRepository): Promise<string[]> =>
  (await allEvents(repo)).flatMap((e) =>
    e.type === 'customer.erased' ? [e.payload.customerId] : [],
  );

describeRepos('account and privacy follow-ups', () => {
  it('never leaves an account without its registration event, and a retry succeeds', async () => {
    const repo = await newRepo();
    const w = await world(repo);
    const post = () => inject(w.app, 'POST', '/v1/public/customers', { payload: signUp });
    const registered = async () =>
      (await allEvents(repo)).filter((e) => e.type === 'customer.registered');

    // The append fails: no account.
    const append = vi.spyOn(repo, 'addAll').mockRejectedValueOnce(new Error('disk'));
    expect((await post()).statusCode).toBe(500);
    append.mockRestore();
    expect(await repo.findCustomerByEmail(STORE, ACCOUNT_EMAIL!)).toBeUndefined();

    // The row fails after the event: still no account, and the retry completes.
    const row = vi.spyOn(repo, 'createCustomer').mockRejectedValueOnce(new Error('disk'));
    expect((await post()).statusCode).toBe(500);
    row.mockRestore();
    expect(await repo.findCustomerByEmail(STORE, ACCOUNT_EMAIL!)).toBeUndefined();
    const ok = await post();
    expect(ok.statusCode).toBe(201);
    const { customerId } = ok.json() as { customerId: string };
    expect((await registered()).map((e) => e.payload)).toContainEqual({ customerId });

    // An address already used writes nothing more.
    const count = (await registered()).length;
    expect((await post()).statusCode).toBe(409);
    expect((await registered()).length).toBe(count);
    expectNoPersonalData(await allEvents(repo));
    await auditOk(w);
  });

  it('changes the password and revokes the other sessions', async () => {
    const w = await world(await newRepo());
    const { app } = w;
    const mine = await bearerSignUp(app, signUp);
    const signIn = (password: string) =>
      inject(app, 'POST', '/v1/public/sessions', {
        payload: { email: ACCOUNT_EMAIL, password },
      });
    const other = (await signIn(PASSWORD!)).json() as { token: string };
    const otherHeaders = { authorization: `Bearer ${other.token}` };
    const change = (payload: object, headers: Record<string, string> = mine.headers) =>
      inject(app, 'POST', '/v1/public/me/password', { payload, headers });
    const next = 'nouveau-motdepasse-5678';
    const valid = { currentPassword: PASSWORD, newPassword: next };

    expect((await change(valid, {})).statusCode).toBe(401);
    expect((await change(valid, { cookie: 'kilo_session=x' })).statusCode).toBe(403);
    const short = await change({ currentPassword: PASSWORD, newPassword: 'court' });
    expect(short.statusCode).toBe(400);
    expect(short.json()).toEqual({ error: 'invalid_fields', fields: ['newPassword'] });
    const wrong = await change({ currentPassword: 'mauvais-mot-de-passe', newPassword: next });
    expect(wrong.statusCode).toBe(403);
    expect(wrong.json()).toEqual({ error: 'invalid_credentials' });

    expect((await change(valid)).statusCode).toBe(204);
    const me = (headers: Record<string, string>) =>
      inject(app, 'GET', '/v1/public/me', { headers });
    expect((await me(mine.headers)).statusCode).toBe(200);
    expect((await me(otherHeaders)).statusCode).toBe(401);
    expect((await signIn(PASSWORD!)).statusCode).toBe(401);
    expect((await signIn(next)).statusCode).toBe(200);
    expectNoPersonalData(await allEvents(w.repo));
  });

  it('locks password change after repeated wrong current passwords', async () => {
    const w = await world(await newRepo());
    const mine = await bearerSignUp(w.app, signUp);
    const change = (currentPassword: string) =>
      inject(w.app, 'POST', '/v1/public/me/password', {
        payload: { currentPassword, newPassword: 'nouveau-motdepasse-5678' },
        headers: mine.headers,
      });
    for (let i = 0; i < 5; i++) expect((await change('mauvais-mot-de-passe')).statusCode).toBe(403);
    expect((await change(PASSWORD!)).statusCode).toBe(429);
  });

  it('signs status links with a dedicated key, keeping the older ones unless a secret is set', async () => {
    const w = await world(await newRepo());
    const guest = await guestPlace(w.app);
    const key = await loadServerKey(w.repo, () => NOW);
    const legacy = createHmac('sha256', String(key.privateKeyJwk.d))
      .update(`order-status:${STORE}:${guest.orderId}`)
      .digest('base64url');
    expect(guest.statusToken).not.toBe(legacy);
    const status = (app: App, token: string) =>
      inject(app, 'GET', `/v1/public/orders/${guest.orderNumber}?token=${token}`);
    expect((await status(w.app, guest.statusToken)).statusCode).toBe(200);
    expect((await status(w.app, legacy)).statusCode).toBe(200);

    const withSecret = buildApp({
      repository: w.repo,
      storeDir: null,
      orderTokenSecret: 'secret-de-test-tres-long-pour-les-jetons',
    });
    expect((await status(withSecret, legacy)).statusCode).toBe(404);
    expect((await status(withSecret, guest.statusToken)).statusCode).toBe(404);
  });

  it('erases a finished guest order on request, once, and only a guest one', async () => {
    const w = await world(await newRepo());
    const { app } = w;
    const guest = await guestPlace(app);
    const erase = (number: string, token: string) =>
      inject(app, 'POST', `/v1/public/orders/${number}/erase?token=${token}`);

    const open = await erase(guest.orderNumber, guest.statusToken);
    expect(open.statusCode).toBe(409);
    expect(open.json()).toEqual({ error: 'order_open' });
    expect((await erase(guest.orderNumber, 'nope')).statusCode).toBe(404);
    expect((await inject(app, 'POST', `/v1/public/orders/K-0000/erase`)).statusCode).toBe(404);

    await inject(app, 'POST', `/v1/public/orders/${guest.orderId}/cancel`, {
      payload: { token: guest.statusToken },
    });
    expect((await erase(guest.orderNumber, guest.statusToken)).statusCode).toBe(204);
    expect((await erase(guest.orderNumber, guest.statusToken)).statusCode).toBe(204);
    expect(await erasedIds(w.repo)).toEqual([`guest-${guest.orderId}`]);
    expect(await w.repo.orderContacts(STORE, [guest.orderId])).toMatchObject([
      { guestName: null, guestPhone: null, erasedAt: NOW },
    ]);

    const account = await bearerSignUp(app, signUp);
    const own = (
      await inject(app, 'POST', '/v1/public/orders', {
        payload: { lines: LINES, slot: await firstSlot(app) },
        headers: account.headers,
      })
    ).json() as { orderNumber: string; statusToken: string };
    const refused = await erase(own.orderNumber, own.statusToken);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toEqual({ error: 'not_guest_order' });

    expectNoPersonalData(await allEvents(w.repo));
    await auditOk(w);
  });

  it('purges what is older than the retention period, once', async () => {
    const w = await world(await newRepo());
    const { app, repo, clock } = w;
    const months = (n: number) => Date.UTC(2026, 2 + n, 10, 8, 0, 0);
    const purge = () => purgeExpiredPersonalData(repo, () => clock.now, 24);
    const account = (n: number) => ({ ...signUp, email: `compte${n}@example.org` });
    const order = async (headers: Record<string, string>) => {
      const res = await inject(app, 'POST', '/v1/public/orders', {
        payload: { lines: LINES, slot: await firstSlot(app) },
        headers,
      });
      expect(res.statusCode).toBe(201);
      return (res.json() as { orderId: string }).orderId;
    };
    const signIn = async (n: number) => {
      const res = await inject(app, 'POST', '/v1/public/sessions', {
        payload: { email: account(n).email, password: PASSWORD },
      });
      return { authorization: `Bearer ${(res.json() as { token: string }).token}` };
    };

    const old = await bearerSignUp(app, account(1));
    await order(old.headers);
    const neverOrdered = await bearerSignUp(app, account(2));
    const returning = await bearerSignUp(app, account(3));
    await order(returning.headers);
    const guest = await guestPlace(app);

    clock.now = months(23);
    expect(await purge()).toEqual({ customers: 0, guestOrders: 0 });
    // The third customer orders again: the retention runs from the last order.
    const recentOrder = await order(await signIn(3));
    const recentGuest = await guestPlace(app);

    clock.now = months(25);
    expect(await purge()).toEqual({ customers: 2, guestOrders: 1 });
    expect(await purge()).toEqual({ customers: 0, guestOrders: 0 });
    expect((await erasedIds(repo)).sort()).toEqual(
      [old.customerId, neverOrdered.customerId, `guest-${guest.orderId}`].sort(),
    );
    for (const id of [old.customerId, neverOrdered.customerId])
      expect(await repo.findCustomer(STORE, id)).toMatchObject({
        displayName: null,
        phone: null,
        email: null,
        passwordHash: null,
        erasedAt: months(25),
      });
    expect(await repo.findCustomer(STORE, returning.customerId)).toMatchObject({
      displayName: ACCOUNT_NAME,
      erasedAt: null,
    });
    expect(await repo.orderContacts(STORE, [guest.orderId])).toMatchObject([
      { guestName: null, guestPhone: null },
    ]);
    expect(await repo.orderContacts(STORE, [recentGuest.orderId])).toMatchObject([
      { guestName: GUEST_NAME, guestPhone: GUEST_PHONE },
    ]);
    expect(await repo.orderContacts(STORE, [recentOrder])).toMatchObject([{ erasedAt: null }]);
    expectNoPersonalData(await allEvents(repo));
    await auditOk(w);
  });
});
