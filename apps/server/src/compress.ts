import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type { FastifyReply, FastifyRequest } from 'fastify';

/** Smaller answers are sent as they are: gzip would save nothing worth its cost. */
export const GZIP_MIN_BYTES = 1024;

/** Runs on the libuv thread pool: the event loop stays free. */
const compress = promisify(gzip);

/** True when `Accept-Encoding` allows gzip (`q=0` refuses it). */
export function acceptsGzip(header: string | undefined): boolean {
  if (!header) return false;
  const quality = new Map<string, number>();
  for (const part of header.split(',')) {
    const [name = '', ...params] = part.split(';').map((x) => x.trim().toLowerCase());
    const q = params.find((p) => p.startsWith('q='));
    quality.set(name, q === undefined ? 1 : Number(q.slice(2)));
  }
  return (quality.get('gzip') ?? quality.get('*') ?? 0) > 0;
}

/** Sends `body` as JSON, gzipped when the client accepts it and it is large enough. */
export async function sendJson(
  req: FastifyRequest,
  reply: FastifyReply,
  body: unknown,
): Promise<FastifyReply> {
  const json = JSON.stringify(body);
  const vary = reply.getHeader('vary');
  reply
    .header('content-type', 'application/json; charset=utf-8')
    .header('vary', vary ? `${String(vary)}, Accept-Encoding` : 'Accept-Encoding');
  const accepted = req.headers['accept-encoding'];
  if (Buffer.byteLength(json) < GZIP_MIN_BYTES || !acceptsGzip(accepted?.toString())) {
    return reply.send(json);
  }
  return reply.header('content-encoding', 'gzip').send(await compress(json));
}
