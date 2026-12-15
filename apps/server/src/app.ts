import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { DeviceTokens, type DeviceIdentity } from './auth.js';
import { ingestEvents } from './ingest.js';
import { MemoryServerEventRepository, type ServerEventRepository } from './repository.js';
import { verifyDeviceChain } from './verify.js';

export const BODY_LIMIT_BYTES = 5 * 1024 * 1024;
export const MAX_PUSH_EVENTS = 1000;
export const MAX_PULL_LIMIT = 500;

export interface AppOptions {
  repository?: ServerEventRepository;
  /** Defaults to the `KILO_DEVICE_TOKENS` environment variable. */
  tokens?: DeviceTokens;
}

export function buildApp(options: AppOptions = {}) {
  const app = Fastify({ bodyLimit: BODY_LIMIT_BYTES });
  const repo = options.repository ?? new MemoryServerEventRepository();
  const tokens = options.tokens ?? DeviceTokens.fromEnv(process.env.KILO_DEVICE_TOKENS);

  // Serialise pushes so concurrent batches never interleave their chain checks.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  app.get('/health', async () => ({ status: 'ok' }));

  /** Returns the device identity, or replies 401/403 and returns undefined. */
  function authenticate(
    req: FastifyRequest<{ Params: { storeId: string } }>,
    reply: FastifyReply,
  ): DeviceIdentity | undefined {
    const header = req.headers.authorization;
    const match = typeof header === 'string' ? /^Bearer (.+)$/.exec(header) : null;
    const identity = match ? tokens.lookup(match[1]!) : undefined;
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

  app.post<{ Params: { storeId: string }; Body: unknown }>(
    '/v1/stores/:storeId/events',
    async (req, reply) => {
      const identity = authenticate(req, reply);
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
      const result = await serial(() =>
        ingestEvents(repo, identity.storeId, identity.deviceId, events),
      );
      if (!result.ok) {
        const { status, ...rest } = result;
        return reply.code(status).send(rest);
      }
      return { accepted: result.accepted, duplicates: result.duplicates, cursor: result.cursor };
    },
  );

  app.get<{ Params: { storeId: string }; Querystring: { after?: string; limit?: string } }>(
    '/v1/stores/:storeId/events',
    async (req, reply) => {
      const identity = authenticate(req, reply);
      if (!identity) return reply;
      const after = parseIntParam(req.query.after, 0, 0, Number.MAX_SAFE_INTEGER);
      const requested = parseIntParam(req.query.limit, MAX_PULL_LIMIT, 1, Number.MAX_SAFE_INTEGER);
      const limit = requested === undefined ? undefined : Math.min(requested, MAX_PULL_LIMIT);
      if (after === undefined || limit === undefined) {
        return reply.code(400).send({ error: 'invalid_query' });
      }
      const { items, more } = await repo.page(identity.storeId, after, limit);
      return {
        events: items.map((i) => i.event),
        cursor: items.at(-1)?.serverSeq ?? after,
        more,
      };
    },
  );

  app.get<{ Params: { storeId: string } }>('/v1/stores/:storeId/verify', async (req, reply) => {
    const identity = authenticate(req, reply);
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
