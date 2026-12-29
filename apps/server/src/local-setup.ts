// K-PLT-156: local automatic setup and local pairing of the till on the server's own computer
// (embedded-database mode only). Two secrets, written to owner-only files in the data folder:
//   setup-secret       creates the store and first manager once (`POST /setup/auto`);
//   local-pair-secret  pairs the local till again later (`POST /setup/local-pair`), once: it is
//                      replaced after each use (K-PLT-179).
// Both routes answer only to a loopback peer. Secrets are renewed at each start and never logged.
// FISCAL: the first store settings and manager are written on the server's own event chain.
import { randomUUID } from 'node:crypto';
import { chmod, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  SERVER_DEVICE_ID,
  STORE_SETTING_KEYS,
  defaultLegalMentions,
  trialKindOfDataset,
  validateAutoSetupRequest,
  type AutoSetupError,
  type AutoSetupRequest,
  type AutoSetupResult,
  type LocalPairing,
  type PinCredential,
} from '@kilo/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { appendLocked, type ServerEventDraft } from './ai/server-events.js';
import {
  FailureLimiter,
  generateDeviceId,
  generateToken,
  safeEqual,
  sha256Hex,
} from './pairing.js';
import { hashManagerPin } from './pin-hash.js';
import type { ServerEventRepository } from './repository.js';

export const SETUP_SECRET_FILE = 'setup-secret';
export const LOCAL_PAIR_SECRET_FILE = 'local-pair-secret';

const PROXY_HEADERS = ['x-forwarded-for', 'forwarded', 'x-real-ip'];

/**
 * True only for a direct connection from this computer. Uses the socket peer (never `req.ip`,
 * which `trustProxy` rewrites) and refuses anything that went through a proxy.
 */
export function isLocalRequest(req: FastifyRequest): boolean {
  if (PROXY_HEADERS.some((h) => req.headers[h] !== undefined)) return false;
  const a = req.socket.remoteAddress ?? '';
  return a === '::1' || /^(::ffff:)?127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(a);
}

async function writeSecret(path: string, secret: string): Promise<void> {
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, `${secret}\n`, { mode: 0o600 });
  await chmod(tmp, 0o600);
  await rename(tmp, path);
}

export interface LocalSetupOptions {
  dataDir: string;
  repository: ServerEventRepository;
  storeId: string;
  now?: () => number;
}

export class LocalSetup {
  private setupSecret: string | undefined = generateToken();
  private localPairSecret = generateToken();
  private pairQueue: Promise<unknown> = Promise.resolve();
  private readonly limiter = new FailureLimiter();
  private busy = false;
  private readonly now: () => number;

  constructor(private readonly opts: LocalSetupOptions) {
    this.now = opts.now ?? Date.now;
  }

  private get setupSecretPath(): string {
    return join(this.opts.dataDir, SETUP_SECRET_FILE);
  }

  private get localPairSecretPath(): string {
    return join(this.opts.dataDir, LOCAL_PAIR_SECRET_FILE);
  }

  /**
   * True once a manager was created here, or when the store already holds events of a till
   * (installed by other means).
   */
  async isSetUp(): Promise<boolean> {
    const { repository, storeId } = this.opts;
    const own = await repository.deviceEvents(storeId, SERVER_DEVICE_ID);
    if (own.some((e) => e.type === 'user.created')) return true;
    const { items } = await repository.page(storeId, 0, own.length + 1);
    return items.some((i) => i.event.deviceId !== SERVER_DEVICE_ID);
  }

  /**
   * Writes the secret files. Call once the server is listening, so that a second instance failing
   * on a busy port never overwrites the secrets of the running one.
   */
  async publish(): Promise<void> {
    await writeSecret(this.localPairSecretPath, this.localPairSecret);
    if (await this.isSetUp()) await this.retireSetupSecret();
    else await writeSecret(this.setupSecretPath, this.setupSecret!);
  }

  private async retireSetupSecret(): Promise<void> {
    this.setupSecret = undefined;
    // A used credential, not business data.
    await rm(this.setupSecretPath, { force: true });
  }

  private async pair(): Promise<LocalPairing> {
    const token = generateToken();
    const deviceId = generateDeviceId();
    const { repository, storeId } = this.opts;
    await repository.saveToken({
      tokenHash: sha256Hex(token),
      storeId,
      deviceId,
      role: 'manager',
      createdAt: this.now(),
    });
    return { storeId, deviceId, token, role: 'manager' };
  }

  /** File first: when the write fails, the old secret stays the valid one and nothing is paired. */
  private async rotateLocalPairSecret(): Promise<void> {
    const next = generateToken();
    await writeSecret(this.localPairSecretPath, next);
    this.localPairSecret = next;
  }

  /** One local pairing at a time, so that a secret is checked and replaced as one step. */
  private oneAtATime<T>(task: () => Promise<T>): Promise<T> {
    const run = this.pairQueue.then(task);
    this.pairQueue = run.catch(() => undefined);
    return run;
  }

  /** Loopback and rate limit. False when the reply is already sent. */
  private admit(req: FastifyRequest, reply: FastifyReply): boolean {
    const wait = this.limiter.retryAfterMs(req.ip, this.now());
    if (wait > 0) {
      void reply
        .code(429)
        .header('retry-after', String(Math.ceil(wait / 1000)))
        .send({ error: 'too_many_attempts' } satisfies AutoSetupError);
      return false;
    }
    return true;
  }

  private authorized(
    req: FastifyRequest,
    reply: FastifyReply,
    secret: string | undefined,
  ): boolean {
    const header = req.headers.authorization;
    const given = typeof header === 'string' ? /^Bearer (.+)$/.exec(header)?.[1] : undefined;
    if (given !== undefined && secret !== undefined && safeEqual(given, secret)) {
      this.limiter.succeed(req.ip);
      return true;
    }
    if (given !== undefined) this.limiter.fail(req.ip, this.now());
    void reply
      .code(401)
      .header('www-authenticate', 'Bearer')
      .send({ error: 'unauthorized' } satisfies AutoSetupError);
    return false;
  }

  private async createStore(
    input: AutoSetupRequest,
    credential: PinCredential,
  ): Promise<string | undefined> {
    const { repository, storeId } = this.opts;
    return repository.withDeviceLock(storeId, SERVER_DEVICE_ID, async () => {
      if (await this.isSetUp()) return undefined;
      const mentions = defaultLegalMentions();
      const settings: [string, string][] = [
        [STORE_SETTING_KEYS.name, input.storeName],
        [STORE_SETTING_KEYS.address, input.addressLines.join('\n')],
        [STORE_SETTING_KEYS.footer, mentions.receiptFooter],
        [STORE_SETTING_KEYS.vatMention, mentions.vatMention],
        [STORE_SETTING_KEYS.returnsNotice, mentions.returnsNotice],
        [STORE_SETTING_KEYS.softwareMention, mentions.softwareMention],
      ];
      const userId = randomUUID();
      const drafts: ServerEventDraft[] = [
        ...settings.map(([key, value]) => ({
          type: 'settings.changed' as const,
          payload: { key, value },
        })),
        {
          type: 'user.created',
          payload: {
            user: { id: userId, name: input.managerName, role: 'manager' },
            credential,
          },
        },
      ];
      // One write: a store is never left half created.
      await appendLocked(repository, storeId, drafts, this.now);
      return userId;
    });
  }

  register(app: FastifyInstance): void {
    const refuse = (reply: FastifyReply, code: number, body: AutoSetupError) =>
      reply.code(code).send(body);
    const notLocal = (reply: FastifyReply) => refuse(reply, 403, { error: 'forbidden' });
    const alreadySetUp = (reply: FastifyReply) =>
      refuse(reply, 403, { error: 'forbidden', messageKey: 'setup.auto.error.alreadySetUp' });

    app.post<{ Body: unknown }>('/setup/auto', async (req, reply) => {
      if (!isLocalRequest(req)) return notLocal(reply);
      if (await this.isSetUp()) return alreadySetUp(reply);
      if (!this.admit(req, reply) || !this.authorized(req, reply, this.setupSecret)) return reply;
      const checked = validateAutoSetupRequest(req.body);
      if (!checked.ok) {
        return refuse(reply, 400, {
          error: 'invalid_body',
          messageKey: 'setup.auto.error.body',
          fields: checked.errors,
        });
      }
      if (this.busy) {
        return refuse(reply, 409, {
          error: 'setup_in_progress',
          messageKey: 'setup.auto.error.inProgress',
        });
      }
      this.busy = true;
      try {
        const input = checked.value;
        const managerUserId = await this.createStore(input, await hashManagerPin(input.managerPin));
        if (managerUserId === undefined) return alreadySetUp(reply);
        await this.retireSetupSecret();
        return {
          storeId: this.opts.storeId,
          managerUserId,
          dataset: input.dataset,
          trialKind: trialKindOfDataset(input.dataset),
          pairing: await this.pair(),
        } satisfies AutoSetupResult;
      } finally {
        this.busy = false;
      }
    });

    app.post('/setup/local-pair', async (req, reply) => {
      if (!isLocalRequest(req)) return notLocal(reply);
      // The reply is never returned from the queued task: awaiting it would hold the queue.
      const outcome = await this.oneAtATime(async () => {
        if (!this.admit(req, reply) || !this.authorized(req, reply, this.localPairSecret)) {
          return 'refused' as const;
        }
        if (!(await this.isSetUp())) return 'notSetUp' as const;
        await this.rotateLocalPairSecret();
        return this.pair();
      });
      if (outcome === 'refused') return reply;
      if (outcome === 'notSetUp') {
        return refuse(reply, 409, { error: 'not_set_up', messageKey: 'setup.auto.error.notSetUp' });
      }
      return outcome;
    });
  }
}
