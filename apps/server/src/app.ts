import { DEVICE_ROLES, auditEvents, type DeviceRole, isTrialOrderEvent } from '@kilo/core';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { parseAllowedOrigins, registerCors } from './cors.js';
import { DeviceTokens, type DeviceIdentity } from './auth.js';
import { sendJson } from './compress.js';
import { ensureMissingArchives, loadServerSigner } from './archive.js';
import { parseHostedMode } from './hosted.js';
import { ingestEvents } from './ingest.js';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository.js';
import {
  FailureLimiter,
  MOBILE_PAIRING_TTL_MS,
  PAIRING_TTL_MS,
  generateDeviceId,
  generatePairingCode,
  generateToken,
  isWellFormedCode,
  normalizePairingCode,
  safeEqual,
  sha256Hex,
} from './pairing.js';
import { registerSetupRoutes, type SetupController } from './setup.js';
import { registerStaticStore, storeDirCandidates } from './static-store.js';
import {
  parseStorybookSwitch,
  registerStaticStorybook,
  storybookDirCandidates,
} from './static-storybook.js';
import { registerStorefront } from './storefront.js';
import { DEFAULT_RETENTION_MONTHS } from './erasure.js';
import { registerOrdering } from './ordering.js';
import { parseOrderTokenSecret } from './status-token.js';
import { SERVER_DEVICE_ID } from './server-events.js';
import { WindowLimiter } from './rate-limit.js';
import { verifyDeviceChain } from './verify.js';

export const BODY_LIMIT_BYTES = 5 * 1024 * 1024;
export const MAX_PUSH_EVENTS = 1000;
export const MAX_PULL_LIMIT = 500;
/**
 * JSON bytes of events per pull page (imported sales days are large). A single larger event is
 * still sent alone. Same size as the push batches of `SyncEngine`.
 */
export const MAX_PULL_BYTES = 2 * 1024 * 1024;
/** Wrong admin tokens allowed per client address and window (provisional). */
export const ADMIN_FAILURE_LIMIT = { max: 10, windowMs: 15 * 60_000 };

export interface AppOptions {
  repository?: ServerEventRepository;
  /** Defaults to the `KILO_DEVICE_TOKENS` environment variable. */
  tokens?: DeviceTokens;
  /** Bearer token for `/admin/*`. Defaults to `KILO_ADMIN_TOKEN`; admin routes are off without it. */
  adminToken?: string;
  /** Byte cap of a pull page. Default `MAX_PULL_BYTES`. */
  maxPullBytes?: number;
  /** Injectable clock (epoch ms), for expiry and lockout tests. */
  now?: () => number;
  pairingTtlMs?: number;
  /** Lifetime of a mobile setup code. Default 5 minutes. */
  mobilePairingTtlMs?: number;
  /**
   * Fastify `trustProxy`. Set it when running behind a reverse proxy so `req.ip` (the pairing
   * lockout key) is the real client and not the proxy. Defaults to `KILO_TRUST_PROXY`, else off.
   */
  trustProxy?: boolean | number | string | string[];
  /** Written in the archive manifests. Defaults to `KILO_SOFTWARE_VERSION`, else `dev`. */
  softwareVersion?: string;
  /** Guided installer (`/setup/*`). Its generated admin token is used when none is configured. */
  setup?: SetupController;
  /** Hosted mode: `/setup/*` is not registered. Defaults to `KILO_HOSTED`. */
  hosted?: boolean;
  /**
   * Extra CORS origins beyond the app shells (`*` allows all). Defaults to `KILO_ALLOWED_ORIGINS`
   * (comma-separated); `kilo-server.json` `allowedOrigins` is merged in by `main.ts`.
   */
  allowedOrigins?: string[];
  /**
   * Origins allowed to read the public storefront routes (`/v1/public/*`), `*` for all. Defaults
   * to `KILO_STOREFRONT_ORIGINS` (comma-separated). The server's own origin is always allowed.
   */
  storefrontOrigins?: string[];
  /**
   * Retention period published by `GET /v1/public/ordering`. `main.ts` passes the parsed
   * `KILO_PII_RETENTION_MONTHS`, the value the purge uses.
   */
  retentionMonths?: number;
  /**
   * Key of the order status tokens (at least 32 characters). Defaults to
   * `KILO_ORDER_TOKEN_SECRET`, else a key derived from the server key.
   */
  orderTokenSecret?: string;
  /** Store served by `/v1/public/storefront`. Defaults to `KILO_STOREFRONT_STORE_ID`, else the only store. */
  storefrontStoreId?: string;
  /**
   * Directory of the built store, served at `/boutique/`. Defaults to `KILO_STORE_DIR`, else
   * `store/` next to the packaged `dist/`, else `apps/store/dist`. `null` turns the store off.
   */
  storeDir?: string | null;
  /** Serve Storybook at `/storybook/` (public). Defaults to `KILO_STORYBOOK`, else on. */
  storybook?: boolean;
  /**
   * Directory of the built Storybook. Defaults to `KILO_STORYBOOK_DIR`, else `storybook/` next to
   * the packaged `dist/`, else `apps/desktop/dist/storybook`. `null` turns it off.
   */
  storybookDir?: string | null;
}

/**
 * Parses `KILO_TRUST_PROXY`: `true`/`false`, a hop count (`1`), or a comma-separated list of
 * addresses/CIDRs. Unset or empty means off.
 */
export function parseTrustProxy(raw: string | undefined): boolean | number | string[] {
  const v = raw?.trim();
  if (!v || v === 'false') return false;
  if (v === 'true') return true;
  if (/^\d+$/.test(v)) return Number(v);
  return v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

/**
 * Turns a hop count `n` into an explicit trust function: the `n` addresses nearest to the server
 * (the socket peer, then `X-Forwarded-For` from the right) are proxies, so `req.ip` is the next
 * one. Fastify 5 ignores a bare number (it trusts nothing), because a hop count cannot check who
 * the socket peer is. Trusting it is safe here because the server port is only reachable through
 * the proxy, in the compose kit (the port is not published) as on Hostinger. A server reachable
 * directly must not set a hop count: any client could then choose its own address. Entries further
 * left than the hop count are written by the client and are never used.
 */
function trustProxyOption(value: boolean | number | string | string[]) {
  if (typeof value !== 'number') return value;
  return (_address: string, hop: number) => hop < value;
}

const MOBILE_DEVICE_ID = /^mobile-[A-Za-z0-9-]{1,64}$/;

export function buildApp(options: AppOptions = {}) {
  const app = Fastify({
    bodyLimit: BODY_LIMIT_BYTES,
    trustProxy: trustProxyOption(
      options.trustProxy ?? parseTrustProxy(process.env.KILO_TRUST_PROXY),
    ),
  });
  registerCors(app, [
    ...parseAllowedOrigins(process.env.KILO_ALLOWED_ORIGINS),
    ...(options.allowedOrigins ?? []),
  ]);
  const repo = options.repository ?? new MemoryServerEventRepository();
  const tokens = options.tokens ?? DeviceTokens.fromEnv(process.env.KILO_DEVICE_TOKENS);

  const currentAdminToken = (): string | undefined =>
    options.adminToken ?? process.env.KILO_ADMIN_TOKEN ?? options.setup?.adminToken();
  const hosted = options.hosted ?? parseHostedMode(process.env.KILO_HOSTED);
  if (options.setup && !hosted) registerSetupRoutes(app, options.setup);
  const now = options.now ?? Date.now;
  const ttl = options.pairingTtlMs ?? PAIRING_TTL_MS;
  const mobileTtl = options.mobilePairingTtlMs ?? MOBILE_PAIRING_TTL_MS;
  const pairLimiter = new FailureLimiter();
  // K-PLT-146: wrong admin tokens per client address (bounded memory).
  const adminFailures = new WindowLimiter(ADMIN_FAILURE_LIMIT);
  const softwareVersion = options.softwareVersion ?? process.env.KILO_SOFTWARE_VERSION ?? 'dev';
  const storeIdPattern = /^[A-Za-z0-9._-]{1,64}$/;
  const devicePattern = storeIdPattern;
  const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

  /** FISCAL: audit of the store's ingested events, shared by the admin and device routes. */
  async function auditStore(storeId: string) {
    const byDevice = await repo.byDevice(storeId);
    const events = [...byDevice.values()].flat();
    const result = await auditEvents(events);
    return { storeId, eventCount: events.length, ...result };
  }

  /**
   * Sends one archive. The register is `deviceId` (route segment or query); without it, the
   * archive of the month when exactly one register has one (the pre-D-F3 behaviour), else 409
   * `device_required` listing the registers.
   */
  async function sendArchive(
    storeId: string,
    month: string,
    deviceId: string | undefined,
    reply: FastifyReply,
  ) {
    if (!monthPattern.test(month)) return reply.code(400).send({ error: 'invalid_month' });
    if (deviceId !== undefined && !devicePattern.test(deviceId)) {
      return reply.code(400).send({ error: 'invalid_device' });
    }
    let device = deviceId;
    if (device === undefined) {
      const devices = (await repo.listArchives(storeId))
        .filter((a) => a.month === month)
        .map((a) => a.deviceId);
      if (devices.length === 0) return reply.code(404).send({ error: 'no_archive' });
      if (devices.length > 1) {
        return reply.code(409).send({ error: 'device_required', devices });
      }
      device = devices[0]!;
    }
    const rec = await repo.findArchive(storeId, month, device);
    if (!rec) return reply.code(404).send({ error: 'no_archive' });
    return reply
      .header('content-type', 'application/x-ndjson')
      .header(
        'content-disposition',
        `attachment; filename="kilo-${storeId}-${month}-${device}.jsonl"`,
      )
      .send(rec.file);
  }

  const archiveList = async (storeId: string) => ({
    archives: (await repo.listArchives(storeId)).map((a) => ({
      month: a.month,
      deviceId: a.deviceId,
      eventCount: a.eventCount,
      createdAt: a.createdAt,
      manifestSignature: a.manifestSignature,
    })),
  });

  app.get('/health', async () => ({ status: 'ok' }));

  // M8 (K-PLT-117): public storefront API, product images, and the static store at /boutique/.
  const storefront = registerStorefront(app, {
    repo,
    now,
    identify,
    ...(options.storefrontOrigins ? { origins: options.storefrontOrigins } : {}),
    ...(options.storefrontStoreId ? { storeId: options.storefrontStoreId } : {}),
  });
  registerStaticStore(app, storeDirCandidates(options.storeDir));
  const storybook = options.storybook ?? parseStorybookSwitch(process.env.KILO_STORYBOOK);
  registerStaticStorybook(app, storybook ? storybookDirCandidates(options.storybookDir) : []);
  // M9 (K-PLT-132): accounts, public order API and the device routes for order contacts.
  registerOrdering(app, {
    repo,
    now,
    identify,
    storefront,
    retentionMonths: options.retentionMonths ?? DEFAULT_RETENTION_MONTHS,
    orderTokenSecret: parseOrderTokenSecret(
      options.orderTokenSecret ?? process.env.KILO_ORDER_TOKEN_SECRET,
    ),
  });

  /** The device identity of the bearer token, or undefined (no reply is sent). */
  async function identify(req: FastifyRequest): Promise<DeviceIdentity | undefined> {
    const header = req.headers.authorization;
    const match = typeof header === 'string' ? /^Bearer (.+)$/.exec(header) : null;
    let identity: DeviceIdentity | undefined;
    if (match) {
      identity = tokens.lookup(match[1]!);
      if (!identity) {
        const rec = await repo.findToken(sha256Hex(match[1]!));
        if (rec) {
          identity = {
            storeId: rec.storeId,
            deviceId: rec.deviceId,
            role: rec.role ?? 'manager',
          };
        }
      }
    }
    return identity;
  }

  /** Returns the device identity, or replies 401/403 and returns undefined. */
  async function authenticate(
    req: FastifyRequest<{ Params: { storeId: string } }>,
    reply: FastifyReply,
  ): Promise<DeviceIdentity | undefined> {
    const identity = await identify(req);
    if (!identity) {
      void reply.code(401).header('www-authenticate', 'Bearer').send({ error: 'unauthorized' });
      return undefined;
    }
    if (identity.storeId !== req.params.storeId) {
      void reply
        .code(403)
        .send({ error: 'forbidden', reason: 'token is not valid for this store' });
      return undefined;
    }
    return identity;
  }

  /**
   * True when the admin bearer token is valid; otherwise replies 503/401/429 and returns false.
   * After `ADMIN_FAILURE_LIMIT.max` wrong tokens an address gets 429 until the window ends, the
   * right token included (else guessing would go on unhindered).
   */
  function adminAuthorized(req: FastifyRequest, reply: FastifyReply): boolean {
    const header = req.headers.authorization;
    const match = typeof header === 'string' ? /^Bearer (.+)$/.exec(header) : null;
    const adminToken = currentAdminToken();
    if (!adminToken) {
      void reply.code(503).send({ error: 'admin_disabled' });
      return false;
    }
    const t = now();
    const wait = adminFailures.retryAfterMs(req.ip, t);
    if (wait > 0) {
      void reply
        .code(429)
        .header('retry-after', String(Math.ceil(wait / 1000)))
        .send({ error: 'too_many_attempts' });
      return false;
    }
    if (!match || !safeEqual(match[1]!, adminToken)) {
      // Only a presented token is a guess: a request without one is not counted.
      if (match) adminFailures.take(req.ip, t);
      void reply.code(401).header('www-authenticate', 'Bearer').send({ error: 'unauthorized' });
      return false;
    }
    return true;
  }

  app.post<{ Params: { deviceId: string }; Body: unknown }>(
    '/admin/devices/:deviceId/revoke',
    async (req, reply) => {
      if (!adminAuthorized(req, reply)) return reply;
      const ident = /^[A-Za-z0-9._-]{1,64}$/;
      const body = req.body as { storeId?: unknown } | null | undefined;
      if (
        body !== null &&
        body !== undefined &&
        (typeof body !== 'object' || Array.isArray(body))
      ) {
        return reply.code(400).send({ error: 'invalid_body' });
      }
      const storeId = body?.storeId;
      if (storeId !== undefined && (typeof storeId !== 'string' || !ident.test(storeId))) {
        return reply.code(400).send({ error: 'invalid_body', reason: 'invalid storeId' });
      }
      if (!ident.test(req.params.deviceId)) {
        return reply.code(400).send({ error: 'invalid_device' });
      }
      const revoked = await repo.revokeDevice(req.params.deviceId, now(), storeId);
      if (revoked === 0) return reply.code(404).send({ error: 'unknown_device' });
      return { revoked };
    },
  );

  app.post<{ Body: unknown }>('/admin/pairing-codes', async (req, reply) => {
    if (!adminAuthorized(req, reply)) return reply;
    const body = req.body as {
      storeId?: unknown;
      deviceId?: unknown;
      label?: unknown;
      role?: unknown;
    } | null;
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return reply.code(400).send({ error: 'invalid_body' });
    }
    const ident = /^[A-Za-z0-9._-]{1,64}$/;
    if (typeof body.storeId !== 'string' || !ident.test(body.storeId)) {
      return reply.code(400).send({ error: 'invalid_body', reason: 'storeId is required' });
    }
    if (
      body.deviceId !== undefined &&
      (typeof body.deviceId !== 'string' ||
        !ident.test(body.deviceId) ||
        body.deviceId === SERVER_DEVICE_ID)
    ) {
      return reply.code(400).send({ error: 'invalid_body', reason: 'invalid deviceId' });
    }
    if (body.label !== undefined && (typeof body.label !== 'string' || body.label.length > 100)) {
      return reply.code(400).send({ error: 'invalid_body', reason: 'invalid label' });
    }
    if (body.role !== undefined && !(DEVICE_ROLES as readonly unknown[]).includes(body.role)) {
      return reply.code(400).send({ error: 'invalid_body', reason: 'invalid role' });
    }
    const code = generatePairingCode();
    const expiresAt = now() + ttl;
    await repo.savePairingCode({
      codeHash: sha256Hex(code),
      role: (body.role as DeviceRole | undefined) ?? 'manager',
      storeId: body.storeId,
      deviceId: body.deviceId ?? generateDeviceId(),
      ...(body.label === undefined ? {} : { label: body.label }),
      expiresAt,
    });
    return { code, expiresAt: new Date(expiresAt).toISOString() };
  });

  /**
   * FISCAL: audit of the events ingested for a store (same rules as the local `auditChain`):
   * chains, ticket numbering, signatures, Z, month and year totals, JET, corrections. Read only.
   * Admin bearer token. 200 with `{ ok, items }` whether or not the audit passes.
   */
  app.get<{ Params: { storeId: string } }>('/admin/stores/:storeId/audit', async (req, reply) => {
    if (!adminAuthorized(req, reply)) return reply;
    if (!/^[A-Za-z0-9._-]{1,64}$/.test(req.params.storeId)) {
      return reply.code(400).send({ error: 'invalid_store' });
    }
    return auditStore(req.params.storeId);
  });

  /** FISCAL: signed monthly archives, admin side. */
  app.get<{ Params: { storeId: string } }>(
    '/admin/stores/:storeId/archives',
    async (req, reply) => {
      if (!adminAuthorized(req, reply)) return reply;
      if (!storeIdPattern.test(req.params.storeId)) {
        return reply.code(400).send({ error: 'invalid_store' });
      }
      return archiveList(req.params.storeId);
    },
  );

  type ArchiveQuery = {
    Params: { storeId: string; month: string; deviceId?: string };
    Querystring: { deviceId?: string };
  };
  const adminArchive = async (req: FastifyRequest<ArchiveQuery>, reply: FastifyReply) => {
    if (!adminAuthorized(req, reply)) return reply;
    if (!storeIdPattern.test(req.params.storeId)) {
      return reply.code(400).send({ error: 'invalid_store' });
    }
    return sendArchive(
      req.params.storeId,
      req.params.month,
      req.params.deviceId ?? req.query.deviceId,
      reply,
    );
  };
  // `/:month/:deviceId` or `/:month?deviceId=` (see docs/modules/platform.md).
  app.get<ArchiveQuery>('/admin/stores/:storeId/archives/:month', adminArchive);
  app.get<ArchiveQuery>('/admin/stores/:storeId/archives/:month/:deviceId', adminArchive);

  /** Public key of the archive signing key. No auth: it is public, and needed to verify offline. */
  app.get('/v1/server-key', async () => ({
    publicKeyJwk: (await loadServerSigner(repo, now)).publicKeyJwk,
  }));

  app.get<{ Params: { storeId: string } }>('/v1/stores/:storeId/archives', async (req, reply) => {
    const identity = await authenticate(req, reply);
    if (!identity) return reply;
    return archiveList(identity.storeId);
  });

  const deviceArchive = async (req: FastifyRequest<ArchiveQuery>, reply: FastifyReply) => {
    const identity = await authenticate(req, reply);
    if (!identity) return reply;
    return sendArchive(
      identity.storeId,
      req.params.month,
      req.params.deviceId ?? req.query.deviceId,
      reply,
    );
  };
  app.get<ArchiveQuery>('/v1/stores/:storeId/archives/:month', deviceArchive);
  app.get<ArchiveQuery>('/v1/stores/:storeId/archives/:month/:deviceId', deviceArchive);

  app.get<{ Params: { storeId: string } }>('/v1/stores/:storeId/audit', async (req, reply) => {
    const identity = await authenticate(req, reply);
    if (!identity) return reply;
    return auditStore(identity.storeId);
  });

  /**
   * K-PLT-094: a paired manager device asks for a one-time code to set up the mobile app.
   * Manager role only (static tokens and register/mobile devices get 403). Single use, short
   * expiry (`mobilePairingTtlMs`, default 5 minutes). The code is exchanged on `/pair` like any
   * other; the resulting token has role `mobile`. Body ignored.
   */
  app.post<{ Params: { storeId: string } }>(
    '/v1/stores/:storeId/mobile-pairing-codes',
    async (req, reply) => {
      const identity = await authenticate(req, reply);
      if (!identity) return reply;
      if (identity.role !== 'manager') {
        return reply.code(403).send({ error: 'forbidden', reason: 'manager role required' });
      }
      const code = generatePairingCode();
      const expiresAt = now() + mobileTtl;
      await repo.savePairingCode({
        codeHash: sha256Hex(code),
        storeId: identity.storeId,
        deviceId: `mobile-${generateDeviceId()}`,
        label: 'Mobile',
        role: 'mobile',
        expiresAt,
      });
      return {
        code,
        storeId: identity.storeId,
        role: 'mobile',
        expiresAt: new Date(expiresAt).toISOString(),
      };
    },
  );

  app.post<{ Body: unknown }>('/pair', async (req, reply) => {
    const key = req.ip;
    const t = now();
    const wait = pairLimiter.retryAfterMs(key, t);
    if (wait > 0) {
      return reply
        .code(429)
        .header('retry-after', String(Math.ceil(wait / 1000)))
        .send({ error: 'too_many_attempts' });
    }
    const body = req.body as { code?: unknown; deviceId?: unknown } | null;
    const code =
      typeof body === 'object' && body !== null && typeof body.code === 'string'
        ? normalizePairingCode(body.code)
        : '';
    const rec = isWellFormedCode(code)
      ? await repo.consumePairingCode(sha256Hex(code), t)
      : undefined;
    if (!rec) {
      pairLimiter.fail(key, t);
      return reply.code(400).send({ error: 'invalid_code' });
    }
    pairLimiter.succeed(key);
    const role = rec.role ?? 'manager';
    let deviceId = rec.deviceId;
    // A mobile code may re-claim a known active mobile device of the same store, so a phone
    // that logged out keeps its identity (and its local events). Never for other roles.
    const wanted = typeof body?.deviceId === 'string' ? body.deviceId : '';
    if (
      role === 'mobile' &&
      MOBILE_DEVICE_ID.test(wanted) &&
      (await repo.hasActiveDevice(rec.storeId, wanted, 'mobile'))
    ) {
      await repo.revokeDevice(wanted, t, rec.storeId);
      deviceId = wanted;
    }
    const token = generateToken();
    await repo.saveToken({
      tokenHash: sha256Hex(token),
      storeId: rec.storeId,
      deviceId,
      ...(rec.label === undefined ? {} : { label: rec.label }),
      role,
      createdAt: t,
    });
    return { storeId: rec.storeId, deviceId, token, role };
  });

  app.post<{ Params: { storeId: string }; Body: unknown }>(
    '/v1/stores/:storeId/events',
    async (req, reply) => {
      const identity = await authenticate(req, reply);
      if (!identity) return reply;
      const body = req.body as { deviceId?: unknown; events?: unknown } | null;
      if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        return reply.code(400).send({ error: 'invalid_body' });
      }
      if (typeof body.deviceId !== 'string' || !Array.isArray(body.events)) {
        return reply
          .code(400)
          .send({ error: 'invalid_body', reason: 'need deviceId and events[]' });
      }
      if (identity.deviceId === SERVER_DEVICE_ID) {
        return reply.code(403).send({ error: 'forbidden', reason: 'reserved device id' });
      }
      if (body.deviceId !== identity.deviceId) {
        return reply
          .code(403)
          .send({ error: 'forbidden', reason: 'a device may only push its own events' });
      }
      if (body.events.length > MAX_PUSH_EVENTS) {
        return reply
          .code(400)
          .send({ error: 'batch_too_large', reason: `at most ${MAX_PUSH_EVENTS} events` });
      }
      const events = body.events as unknown[];
      // FISCAL: what only the server may write (M9) is refused from a register's chain.
      // Exception: the sample orders of a trial store, written by its trial data loader.
      let forged = events.findIndex((e) => isServerOnly(e) && !isTrialOrderEvent(e));
      if (forged < 0) {
        const sample = events.findIndex(isServerOnly);
        if (
          sample >= 0 &&
          !events.some(isTrialStoreSetting) &&
          !(await repo.deviceEvents(identity.storeId, identity.deviceId)).some(isTrialStoreSetting)
        )
          forged = sample;
      }
      if (forged >= 0) {
        return reply
          .code(400)
          .send({ error: 'invalid_event', index: forged, reason: 'server only event type' });
      }
      // Imports are a manager task on a till or back office: a paired phone only creates sheets
      // and receipts. Its own commands refuse them already; this holds for any mobile token.
      if (identity.role === 'mobile') {
        const imported = events.findIndex(isImportEvent);
        if (imported >= 0) {
          return reply.code(403).send({
            error: 'forbidden',
            index: imported,
            reason: 'a mobile device cannot import',
          });
        }
      }
      const result = await repo.withDeviceLock(identity.storeId, identity.deviceId, () =>
        ingestEvents(repo, identity.storeId, identity.deviceId, events),
      );
      if (!result.ok) {
        const { status, ...rest } = result;
        return reply.code(status).send(rest);
      }
      // M8: the public storefront sees the new events on its next request.
      if (result.accepted > 0) storefront.projections.markDirty(identity.storeId);
      // FISCAL: every month closure the server holds gets its signed archive (per register and
      // month). Checked on each accepted push, duplicates included, so an archive whose build
      // failed is rebuilt at the next push. The events are already stored: a failure here must
      // not fail the push (a sale never waits on this), it is logged.
      try {
        const errors = await ensureMissingArchives(repo, identity.storeId, {
          now,
          softwareVersion,
        });
        for (const err of errors) req.log.error({ err }, 'archive build failed');
      } catch (err) {
        req.log.error({ err }, 'archive check failed');
      }
      return { accepted: result.accepted, duplicates: result.duplicates, cursor: result.cursor };
    },
  );

  app.get<{ Params: { storeId: string }; Querystring: { after?: string; limit?: string } }>(
    '/v1/stores/:storeId/events',
    async (req, reply) => {
      const identity = await authenticate(req, reply);
      if (!identity) return reply;
      const after = parseIntParam(req.query.after, 0, 0, Number.MAX_SAFE_INTEGER);
      const requested = parseIntParam(req.query.limit, MAX_PULL_LIMIT, 1, Number.MAX_SAFE_INTEGER);
      const limit = requested === undefined ? undefined : Math.min(requested, MAX_PULL_LIMIT);
      if (after === undefined || limit === undefined) {
        return reply.code(400).send({ error: 'invalid_query' });
      }
      // A short page with `more` is what every client already loops on: no contract change.
      const { items, more } = await repo.page(
        identity.storeId,
        after,
        limit,
        options.maxPullBytes ?? MAX_PULL_BYTES,
      );
      // K-PLT-162: a phone's first download is tens of megabytes of JSON.
      return sendJson(req, reply, {
        events: items.map((i) => i.event),
        cursor: items.at(-1)?.serverSeq ?? after,
        more,
      });
    },
  );

  app.get<{ Params: { storeId: string } }>('/v1/stores/:storeId/verify', async (req, reply) => {
    const identity = await authenticate(req, reply);
    if (!identity) return reply;
    const byDevice = await repo.byDevice(identity.storeId);
    const devices = [];
    for (const [deviceId, events] of [...byDevice].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      devices.push(await verifyDeviceChain(deviceId, events));
    }
    return { ok: devices.every((d) => d.ok), devices };
  });

  return app;
}

/** `order.placed`, `customer.*` and a cancellation in the customer's name. */
function isServerOnly(raw: unknown): boolean {
  const e = raw as { type?: unknown; payload?: { by?: unknown } } | null;
  if (typeof e?.type !== 'string') return false;
  if (e.type === 'order.placed' || e.type.startsWith('customer.')) return true;
  return e.type === 'order.cancelled' && e.payload?.by === 'customer';
}

/**
 * What only an import writes: sales history, links to a former system, opening stock, and new
 * suppliers, products or references carrying a former system's id.
 */
function isImportEvent(raw: unknown): boolean {
  const e = raw as { type?: unknown; payload?: Record<string, unknown> } | null;
  if (typeof e?.type !== 'string') return false;
  if (
    e.type === 'sales_history.imported' ||
    e.type === 'external_ref.linked' ||
    e.type === 'stock.opening_pending'
  )
    return true;
  if (e.type === 'stock.moved') return e.payload?.reason === 'opening';
  // Closing a warning about opening stock is part of the import, unlike a delivery warning.
  if (e.type === 'issue.settled') {
    const id = e.payload?.['issueId'];
    return typeof id === 'string' && id.startsWith('opening:');
  }
  const created = /^(supplier|product|supplier_product)\.created$/.exec(e.type);
  if (!created) return false;
  const entity = e.payload?.[created[1] === 'supplier_product' ? 'supplierProduct' : created[1]!];
  return !!(entity as { externalRef?: unknown } | undefined)?.externalRef;
}

/** The `store.trial` setting written by the trial data loader before any data (K-PLT-057). */
function isTrialStoreSetting(raw: unknown): boolean {
  const e = raw as { type?: unknown; payload?: { key?: unknown; value?: unknown } } | null;
  return (
    e?.type === 'settings.changed' &&
    e.payload?.key === 'store.trial' &&
    typeof e.payload.value === 'string' &&
    e.payload.value.startsWith('pilot:')
  );
}

function parseIntParam(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number | undefined {
  if (raw === undefined) return fallback;
  if (!/^\d+$/.test(raw)) return undefined;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : undefined;
}
