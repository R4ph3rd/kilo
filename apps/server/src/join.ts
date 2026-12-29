// K-PLT-160: short join codes. A manager creates one, another device of the store network redeems
// it for a pairing. Codes live in memory only, as keyed hashes: a restart invalidates them.
import { createHmac, randomBytes, randomInt } from 'node:crypto';
import {
  JOIN_CODE_LENGTH,
  JOIN_CODE_TTL_MS,
  JOIN_MAX_LIVE_CODES,
  isLanHost,
  type DeviceRole,
} from '@kilo/core';
import type { FastifyRequest } from 'fastify';

/** Wrong tries, all peers together, a code survives. Stops a guess spread over many addresses. */
export const JOIN_CODE_MAX_WRONG_TRIES = 20;

const PROXY_HEADERS = ['x-forwarded-for', 'forwarded', 'x-real-ip'];

/**
 * True for a direct connection from the store network. Uses the socket peer (never `req.ip`, which
 * `trustProxy` rewrites) and refuses anything relayed by a proxy, whose own address is local.
 */
export function isLanPeer(req: FastifyRequest): boolean {
  if (PROXY_HEADERS.some((h) => req.headers[h] !== undefined)) return false;
  const peer = (req.socket.remoteAddress ?? '').replace(/^::ffff:(?=\d)/i, '').split('%')[0]!;
  return isLanHost(peer) && /[.:]/.test(peer);
}

interface LiveCode {
  hash: string;
  storeId: string;
  role: DeviceRole;
  expiresAt: number;
  wrongTriesAtCreation: number;
}

export class JoinCodes {
  private readonly key = randomBytes(32);
  private live: LiveCode[] = [];
  private wrongTries = 0;

  private hash(code: string): string {
    return createHmac('sha256', this.key).update(code).digest('hex');
  }

  private prune(now: number): void {
    this.live = this.live.filter(
      (c) =>
        c.expiresAt > now && this.wrongTries - c.wrongTriesAtCreation < JOIN_CODE_MAX_WRONG_TRIES,
    );
  }

  /** At most `JOIN_MAX_LIVE_CODES` live codes: a new one retires the oldest. */
  create(storeId: string, role: DeviceRole, now: number): { code: string; expiresAt: number } {
    this.prune(now);
    let code: string;
    let hash: string;
    do {
      code = String(randomInt(10 ** JOIN_CODE_LENGTH)).padStart(JOIN_CODE_LENGTH, '0');
      hash = this.hash(code);
    } while (this.live.some((c) => c.hash === hash));
    const expiresAt = now + JOIN_CODE_TTL_MS;
    this.live.push({ hash, storeId, role, expiresAt, wrongTriesAtCreation: this.wrongTries });
    this.live = this.live.slice(-JOIN_MAX_LIVE_CODES);
    return { code, expiresAt };
  }

  /** Single use: a match is removed before returning. A miss counts as a wrong try. */
  consume(
    code: string | undefined,
    now: number,
  ): { storeId: string; role: DeviceRole } | undefined {
    this.prune(now);
    const hash = code === undefined ? undefined : this.hash(code);
    const found = this.live.find((c) => c.hash === hash);
    if (!found) {
      this.wrongTries++;
      return undefined;
    }
    this.live = this.live.filter((c) => c !== found);
    return { storeId: found.storeId, role: found.role };
  }
}
