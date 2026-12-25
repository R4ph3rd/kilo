import type { FastifyInstance } from 'fastify';

/** Origins of the app shells: Tauri, Capacitor, and the web build served locally (any port). */
const DEFAULT_ORIGINS = new Set([
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'capacitor://localhost',
  'http://localhost',
  'https://localhost',
]);
const LOCAL_ANY_PORT = /^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/;

export const CORS_ALLOWED_METHODS = 'GET, POST, PUT, DELETE, OPTIONS';
export const CORS_ALLOWED_HEADERS = 'authorization, content-type, x-kilo-setup-token';
export const CORS_EXPOSED_HEADERS = 'retry-after, content-disposition';
export const CORS_MAX_AGE_SECONDS = 600;

/** Comma-separated list to origins; blanks dropped, trailing slashes removed. */
export function parseAllowedOrigins(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((x) => x.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/** Returns a predicate: is this `Origin` header value allowed (`*` only when configured)? */
export function originMatcher(extra: readonly string[]): (origin: string) => boolean {
  const extras = new Set(extra);
  const any = extras.has('*');
  return (origin) =>
    any || DEFAULT_ORIGINS.has(origin) || LOCAL_ANY_PORT.test(origin) || extras.has(origin);
}

/**
 * CORS for the app shells. Auth is by bearer token in the `Authorization` header only (no cookies),
 * so credentials are never sent by the browser and an allowed origin gains nothing a token holder
 * lacks. The allowed origin is echoed back (never `*`). A disallowed origin gets no CORS headers:
 * the browser blocks the answer, and the request is otherwise handled as usual.
 */
export function registerCors(app: FastifyInstance, extraOrigins: readonly string[]): void {
  const allowed = originMatcher(extraOrigins);

  app.addHook('onRequest', async (req, reply) => {
    const origin = req.headers.origin;
    if (typeof origin !== 'string' || !allowed(origin)) return;
    reply.header('access-control-allow-origin', origin);
    reply.header('vary', 'Origin');
    reply.header('access-control-expose-headers', CORS_EXPOSED_HEADERS);
    if (req.method === 'OPTIONS') {
      reply
        .header('access-control-allow-methods', CORS_ALLOWED_METHODS)
        .header('access-control-allow-headers', CORS_ALLOWED_HEADERS)
        .header('access-control-max-age', String(CORS_MAX_AGE_SECONDS))
        .code(204)
        .send();
      return reply;
    }
  });
}
