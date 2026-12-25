// Manager routes of AI image generation (K-PLT-140), under `/v1/stores/:storeId/ai-images`.
// No route ever returns the API key, and no error or log line carries a request body.
import { validateAiImageSettings, type AiImageError, type AiImageSettings } from '@kilo/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { DeviceIdentity } from '../auth.js';
import { ProviderError } from './provider.js';
import { AiImageRefusal, type AiImageService } from './service.js';

const API_KEY = /^[\x21-\x7e]{10,200}$/;
// eslint-disable-next-line no-control-regex
const ID = /^[^\u0000-\u001f]{1,128}$/;
const BODY_MAX = 4096;

const STATUS: Partial<Record<AiImageError, number>> = {
  secret_unset: 503,
  daily_cap_reached: 429,
  not_found: 404,
};

const SECRET_UNSET =
  'Set the KILO_SECRET_KEY environment variable (at least 16 characters) on the server, then ' +
  'restart it, to save an API key.';

export interface AiImageRouteOptions {
  service: AiImageService;
  /** Replies 401/403 and returns undefined when the token is not valid for the store. */
  authenticate: (
    req: FastifyRequest<{ Params: { storeId: string } }>,
    reply: FastifyReply,
  ) => Promise<DeviceIdentity | undefined>;
}

export function registerAiImageRoutes(app: FastifyInstance, opts: AiImageRouteOptions): void {
  const { service } = opts;
  const base = '/v1/stores/:storeId/ai-images';
  type Req = FastifyRequest<{ Params: { storeId: string }; Body: unknown }>;

  /**
   * Manager token check before the body is read, then the handler with refusals mapped to
   * responses. The route has its own error handler: a JSON parse error quotes the body, which may
   * hold the key.
   */
  function route(
    method: 'GET' | 'PUT' | 'POST' | 'DELETE',
    path: string,
    handler: (identity: DeviceIdentity, req: Req, reply: FastifyReply) => Promise<unknown>,
  ): void {
    const identities = new WeakMap<object, DeviceIdentity>();
    app.route<{ Params: { storeId: string }; Body: unknown }>({
      method,
      url: `${base}${path}`,
      bodyLimit: BODY_MAX,
      onRequest: async (req, reply) => {
        const identity = await opts.authenticate(req, reply);
        if (!identity) return reply;
        if (identity.role !== 'manager') {
          return reply.code(403).send({ error: 'forbidden', reason: 'manager role required' });
        }
        identities.set(req, identity);
      },
      errorHandler: (err, req, reply) => {
        const status = (err as { statusCode?: number }).statusCode ?? 500;
        if (status >= 500) {
          req.log.error({ error: (err as Error).name }, 'ai images request failed');
          return reply.code(500).send({ error: 'internal' });
        }
        return reply.code(status).send({ error: 'invalid_request' });
      },
      handler: async (req, reply) => {
        try {
          return await handler(identities.get(req)!, req, reply);
        } catch (err) {
          if (!(err instanceof AiImageRefusal)) throw err;
          return reply.code(STATUS[err.code] ?? 409).send({
            error: err.code,
            ...(err.code === 'secret_unset' ? { reason: SECRET_UNSET } : {}),
          });
        }
      },
    });
  }

  const object = (v: unknown): Record<string, unknown> | undefined =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : undefined;
  const invalid = (reply: FastifyReply, reason: string) =>
    reply.code(400).send({ error: 'invalid_body', reason });

  route('GET', '', (identity) => service.status(identity.storeId));

  route('PUT', '/settings', async (identity, req, reply) => {
    const problem = validateAiImageSettings(req.body);
    // The validator names fields, never values.
    if (problem) return invalid(reply, problem);
    const { enabled, provider, model, dailyCap } = req.body as AiImageSettings;
    return service.saveSettings(identity.storeId, { enabled, provider, model, dailyCap });
  });

  route('PUT', '/key', async (identity, req, reply) => {
    const apiKey = object(req.body)?.apiKey;
    if (typeof apiKey !== 'string' || !API_KEY.test(apiKey)) {
      return invalid(reply, 'apiKey: 10 to 200 printable characters without spaces');
    }
    await service.saveKey(identity.storeId, apiKey, identity.deviceId);
    return { keySaved: true };
  });

  route('DELETE', '/key', async (identity) => {
    await service.removeKey(identity.storeId, identity.deviceId);
    return { keySaved: false };
  });

  route('POST', '/key/test', async (identity) => {
    try {
      await service.testKey(identity.storeId);
      return { ok: true };
    } catch (err) {
      if (err instanceof ProviderError) return { ok: false, error: err.code };
      throw err;
    }
  });

  route('POST', '/generate', async (identity, req, reply) => {
    const body = object(req.body);
    if (body?.all === 'missing') {
      return reply.code(202).send(await service.requestMissing(identity.storeId));
    }
    const { target, id } = body ?? {};
    if ((target !== 'product' && target !== 'offer') || typeof id !== 'string' || !ID.test(id)) {
      return invalid(reply, "need { target: 'product' | 'offer', id } or { all: 'missing' }");
    }
    const queued = await service.request(identity.storeId, target, id);
    return reply.code(202).send({ queued, skippedForCap: 0 });
  });
}
