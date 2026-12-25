// Public storefront API and product images (M8, K-PLT-117).
//
// - GET /v1/public/storefront, GET /v1/public/stores/:storeId/storefront: the `Storefront` of
//   `@kilo/core`, built from the store's events (D5: nothing else is exposed).
// - POST /v1/storefront/images (device token, manager or mobile role) and GET /v1/public/images/:id (D6).
// Public routes need no token; they are read-only and cacheable.
import { createHash, randomUUID } from 'node:crypto';
import {
  buildStorefront,
  emptyStorefrontSource,
  reduceStorefrontSource,
  staleGeneratedTargets,
  type StorefrontSource,
} from '@kilo/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { parseAllowedOrigins } from './cors.js';
import type { DeviceIdentity } from './auth.js';
import { detectImage, IMAGE_CONTENT_TYPES } from './image-meta.js';
import type { ServerEventRepository } from './repository.js';

/** Largest accepted upload (the browser resizes before sending, so this is generous). */
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
/** Uploads per device and window: protects the database from a runaway client. */
export const IMAGE_UPLOADS_PER_WINDOW = 30;
export const IMAGE_UPLOAD_WINDOW_MS = 60_000;
export const STOREFRONT_MAX_AGE_SECONDS = 30;
/** A request re-reads the store head from the repository at most this often (local ingests are immediate). */
const HEAD_CHECK_INTERVAL_MS = 1000;
const PAGE = 500;
const STORE_ID = /^[A-Za-z0-9._-]{1,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/* ------------------------------ projection cache ------------------------------ */

interface StoreProjection {
  /** The repository the source was folded from (the switchable proxy exposes `current`). */
  origin: unknown;
  source: StorefrontSource;
  /** Highest serverSeq folded in. Every event is applied exactly once. */
  cursor: number;
  checkedAt: number;
  dirty: boolean;
  /** Baskets whose generated image no longer matches their contents, as of `cursor`. */
  staleOfferIds: string[];
  tail: Promise<unknown>;
  /** Last built body with `generatedAt` blanked, to keep the ETag stable while content is. */
  fingerprint?: string;
  body?: string;
  etag?: string;
}

/**
 * In-memory `StorefrontSource` per store, folded incrementally from the event log: the first
 * request seeds it from the repository, later ones apply only the events after `cursor` (read by
 * `serverSeq`, so an event is never applied twice and the stock sum stays exact). A push accepted
 * by this process marks the store dirty, so the next request sees it at once; events written by
 * another process are seen within `HEAD_CHECK_INTERVAL_MS`.
 */
export class StorefrontProjections {
  private readonly stores = new Map<string, StoreProjection>();

  constructor(
    private readonly repo: ServerEventRepository,
    private readonly clock: () => number,
  ) {}

  markDirty(storeId: string): void {
    const p = this.stores.get(storeId);
    if (p) p.dirty = true;
  }

  /** Runs `use` with the up-to-date projection of the store, serialised per store. */
  async with<T>(storeId: string, use: (p: StoreProjection) => T): Promise<T> {
    let p = this.stores.get(storeId);
    if (!p) {
      p = {
        origin: undefined,
        source: emptyStorefrontSource(),
        cursor: 0,
        checkedAt: -Infinity,
        dirty: true,
        staleOfferIds: [],
        tail: Promise.resolve(),
      };
      this.stores.set(storeId, p);
    }
    const proj = p;
    const run = proj.tail.then(async () => {
      await this.catchUp(storeId, proj);
      return use(proj);
    });
    proj.tail = run.catch(() => undefined);
    return run;
  }

  private async catchUp(storeId: string, p: StoreProjection): Promise<void> {
    const t = this.clock();
    const origin = (this.repo as { current?: unknown }).current ?? this.repo;
    if (!p.dirty && p.origin === origin && t - p.checkedAt < HEAD_CHECK_INTERVAL_MS) return;
    const head = await this.repo.head(storeId);
    if (p.origin !== origin || head < p.cursor) {
      // The repository was replaced (installer switch, restore): start again from its log.
      p.source = emptyStorefrontSource();
      p.cursor = 0;
      p.origin = origin;
      p.staleOfferIds = [];
      delete p.fingerprint;
    }
    const folded = p.cursor;
    while (p.cursor < head) {
      const { items, more } = await this.repo.page(storeId, p.cursor, PAGE);
      for (const it of items) {
        reduceStorefrontSource(p.source, it.event);
        p.cursor = it.serverSeq;
      }
      if (!more || items.length === 0) break;
    }
    if (p.cursor !== folded) {
      // If staleness cannot be computed, hide every generated basket image rather than fail.
      p.staleOfferIds = await staleGeneratedTargets(p.source).then(
        (stale) => stale.offerIds,
        () => Object.keys(p.source.generatedOfferImages ?? {}),
      );
    }
    p.dirty = false;
    p.checkedAt = t;
  }

  /** Storefront at `now` as JSON with a strong ETag; content-identical builds share both. */
  async render(storeId: string, nowIso: string): Promise<{ body: string; etag: string }> {
    return this.with(storeId, (p) => {
      const sf = buildStorefront(publicSource(p), nowIso);
      const fingerprint = JSON.stringify({ ...sf, generatedAt: '' });
      if (p.fingerprint !== fingerprint || !p.body || !p.etag) {
        // generatedAt is the instant this exact content was first produced, so an unchanged
        // storefront keeps the same bytes (and ETag) from one request to the next.
        p.fingerprint = fingerprint;
        p.body = JSON.stringify(sf);
        p.etag = `"${createHash('sha256').update(p.body).digest('hex').slice(0, 32)}"`;
      }
      return { body: p.body, etag: p.etag };
    });
  }
}

/**
 * Décision provisoire (P1): a basket whose contents changed since its image was generated shows
 * no generated image until it is regenerated (the store falls back to its illustration). Only the
 * public view is filtered: the event log and the source keep the image.
 */
function publicSource(p: StoreProjection): StorefrontSource {
  if (p.staleOfferIds.length === 0) return p.source;
  const generated = { ...p.source.generatedOfferImages };
  for (const id of p.staleOfferIds) delete generated[id];
  return { ...p.source, generatedOfferImages: generated };
}

/* ------------------------------ helpers ------------------------------ */

/** True when `If-None-Match` matches `etag` (list, `*` and weak forms accepted). */
export function etagMatches(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  if (header.trim() === '*') return true;
  return header
    .split(',')
    .map((x) => x.trim().replace(/^W\//, ''))
    .includes(etag);
}

export interface StorefrontOptions {
  repo: ServerEventRepository;
  now: () => number;
  /** Resolves the bearer token of a device (shared with the other device routes). */
  identify: (req: FastifyRequest) => Promise<DeviceIdentity | undefined>;
  /** Origins allowed to read the public routes (`*` for all). Default: same origin only. */
  origins?: string[];
  /** Store served by `/v1/public/storefront`. Default: `KILO_STOREFRONT_STORE_ID`, else the only store. */
  storeId?: string;
}

export interface StorefrontApi {
  projections: StorefrontProjections;
}

export function registerStorefront(app: FastifyInstance, opts: StorefrontOptions): StorefrontApi {
  const { repo, now } = opts;
  const projections = new StorefrontProjections(repo, now);
  const origins = new Set([
    ...parseAllowedOrigins(process.env.KILO_STOREFRONT_ORIGINS),
    ...(opts.origins ?? []),
  ]);
  const anyOrigin = origins.has('*');

  /* ---- CORS of the public routes only (the device CORS of cors.ts is untouched) ---- */
  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/v1/public/')) return;
    const origin = req.headers.origin;
    if (typeof origin !== 'string' || reply.hasHeader('access-control-allow-origin')) return;
    let sameOrigin: boolean;
    try {
      sameOrigin = new URL(origin).host === req.headers.host;
    } catch {
      return;
    }
    if (!anyOrigin && !sameOrigin && !origins.has(origin)) return;
    reply.header('access-control-allow-origin', origin);
    reply.header('vary', 'Origin');
    reply.header('access-control-expose-headers', 'etag');
    if (req.method === 'OPTIONS') {
      reply
        .header('access-control-allow-methods', 'GET, HEAD, OPTIONS')
        .header('access-control-allow-headers', 'if-none-match')
        .header('access-control-max-age', '600')
        .code(204)
        .send();
      return reply;
    }
  });

  /* ---- storefront JSON ---- */
  let storeCache: { at: number; ids: string[] } | undefined;
  async function defaultStoreId(): Promise<string | { error: string; status: number }> {
    const configured = opts.storeId ?? process.env.KILO_STOREFRONT_STORE_ID;
    if (configured) return configured;
    const t = now();
    if (!storeCache || t - storeCache.at > 5000) storeCache = { at: t, ids: await repo.storeIds() };
    const ids = storeCache.ids;
    if (ids.length === 1) return ids[0]!;
    return ids.length === 0
      ? { error: 'store_not_found', status: 404 }
      : { error: 'store_required', status: 409 };
  }

  async function sendStorefront(storeId: string, req: FastifyRequest, reply: FastifyReply) {
    if (!STORE_ID.test(storeId)) return reply.code(400).send({ error: 'invalid_store' });
    if ((await repo.head(storeId)) === 0) return reply.code(404).send({ error: 'store_not_found' });
    const { body, etag } = await projections.render(storeId, new Date(now()).toISOString());
    reply
      .header('etag', etag)
      .header('cache-control', `public, max-age=${STOREFRONT_MAX_AGE_SECONDS}`)
      .header('x-content-type-options', 'nosniff')
      .header('vary', 'Origin');
    if (etagMatches(req.headers['if-none-match'], etag)) return reply.code(304).send();
    return reply.header('content-type', 'application/json; charset=utf-8').send(body);
  }

  app.get('/v1/public/storefront', async (req, reply) => {
    const id = await defaultStoreId();
    if (typeof id !== 'string') return reply.code(id.status).send({ error: id.error });
    return sendStorefront(id, req, reply);
  });
  app.get<{ Params: { storeId: string } }>(
    '/v1/public/stores/:storeId/storefront',
    async (req, reply) => sendStorefront(req.params.storeId, req, reply),
  );

  /* ---- images ---- */
  const uploads = new Map<string, number[]>();
  const uploadError = (reply: FastifyReply, status: number, error: string) =>
    reply.code(status).send({ error });

  app.addContentTypeParser(
    [...IMAGE_CONTENT_TYPES],
    { parseAs: 'buffer', bodyLimit: IMAGE_MAX_BYTES },
    (_req, body, done) => done(null, body),
  );

  /**
   * Device token with the manager role (the store editor) or the mobile role (product photos,
   * provisional decision U-2).
   * Static `KILO_DEVICE_TOKENS` entries carry no role and are refused, like mobile setup codes.
   * Runs before the body is read, so an unauthenticated client cannot make the server buffer it.
   */
  app.post(
    '/v1/storefront/images',
    {
      bodyLimit: IMAGE_MAX_BYTES,
      onRequest: async (req, reply) => {
        const identity = await opts.identify(req);
        if (!identity) {
          return reply
            .code(401)
            .header('www-authenticate', 'Bearer')
            .send({ error: 'unauthorized' });
        }
        if (identity.role !== 'manager' && identity.role !== 'mobile') {
          return reply
            .code(403)
            .send({ error: 'forbidden', reason: 'manager or mobile role required' });
        }
        (req as FastifyRequest & { kiloIdentity?: DeviceIdentity }).kiloIdentity = identity;
        const t = now();
        const recent = (uploads.get(identity.deviceId) ?? []).filter(
          (x) => t - x < IMAGE_UPLOAD_WINDOW_MS,
        );
        if (recent.length >= IMAGE_UPLOADS_PER_WINDOW) {
          const wait = Math.ceil((recent[0]! + IMAGE_UPLOAD_WINDOW_MS - t) / 1000);
          return reply
            .code(429)
            .header('retry-after', String(wait))
            .send({ error: 'too_many_uploads' });
        }
        recent.push(t);
        uploads.set(identity.deviceId, recent);
      },
      errorHandler: (err, _req, reply) => {
        const code = (err as { code?: string }).code;
        if (code === 'FST_ERR_CTP_BODY_TOO_LARGE')
          return uploadError(reply, 413, 'image_too_large');
        if (code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE')
          return uploadError(reply, 415, 'unsupported_media_type');
        const status = (err as { statusCode?: number }).statusCode ?? 500;
        return reply.code(status).send({ error: 'invalid_request' });
      },
    },
    async (req, reply) => {
      const identity = (req as FastifyRequest & { kiloIdentity?: DeviceIdentity }).kiloIdentity!;
      const declared = (req.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();
      if (!(IMAGE_CONTENT_TYPES as readonly string[]).includes(declared))
        return uploadError(reply, 415, 'unsupported_media_type');
      const bytes = req.body;
      if (!Buffer.isBuffer(bytes) || bytes.length === 0)
        return uploadError(reply, 400, 'empty_body');
      if (bytes.length > IMAGE_MAX_BYTES) return uploadError(reply, 413, 'image_too_large');
      const info = detectImage(bytes);
      if (!info || info.contentType !== declared) {
        return uploadError(reply, 415, 'unsupported_media_type');
      }
      const saved = await repo.saveImage({
        id: randomUUID(),
        sha256: createHash('sha256').update(bytes).digest('hex'),
        contentType: info.contentType,
        bytes: new Uint8Array(bytes),
        width: info.width,
        height: info.height,
        createdAt: now(),
        createdBy: identity.deviceId,
      });
      return reply.code(saved.created ? 201 : 200).send({ imageId: saved.id });
    },
  );

  app.get<{ Params: { id: string } }>('/v1/public/images/:id', async (req, reply) => {
    const id = req.params.id.toLowerCase();
    const img = UUID.test(id) ? await repo.findImage(id) : undefined;
    if (!img) return reply.code(404).send({ error: 'image_not_found' });
    const etag = `"${img.sha256}"`;
    reply
      .header('etag', etag)
      .header('cache-control', 'public, max-age=31536000, immutable')
      .header('x-content-type-options', 'nosniff')
      .header('cross-origin-resource-policy', 'cross-origin')
      .header('vary', 'Origin');
    if (etagMatches(req.headers['if-none-match'], etag)) return reply.code(304).send();
    return reply.header('content-type', img.contentType).send(Buffer.from(img.bytes));
  });

  return { projections };
}
