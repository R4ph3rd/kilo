// AI image generation (K-PLT-140): eligibility, the queue with retries, the daily cap, storage and
// events. The queue lives in memory: jobs are lost on restart. Sales never wait for any of it.
import { createHash, randomUUID } from 'node:crypto';
import {
  SERVER_DEVICE_ID,
  basketImageInput,
  buildImagePrompt,
  effectiveImage,
  effectiveOfferImage,
  imagePromptHash,
  imageSourceHash,
  personalImageId,
  productImageInput,
  staleGeneratedTargets,
  type AiImageError,
  type AiImageJob,
  type AiImageSettings,
  type AiImageTarget,
  type AiImagesStatus,
  type ImagePromptInput,
  type KiloEvent,
  type StorefrontSource,
} from '@kilo/core';
import { detectImage } from '../image-meta.js';
import type { ServerEventRepository } from '../repository.js';
import { IMAGE_MAX_BYTES, type StorefrontProjections } from '../storefront.js';
import { GEMINI_DEFAULT_IMAGE_MODEL, geminiProvider } from './gemini.js';
import { ProviderError, type GeneratedBytes, type ImageProvider } from './provider.js';
import { secretBox, type SecretBox } from './secret.js';
import { appendServerEvent } from './server-events.js';

export const DEFAULT_AI_SETTINGS: AiImageSettings = {
  enabled: false,
  provider: 'gemini',
  model: GEMINI_DEFAULT_IMAGE_MODEL,
  dailyCap: 50,
};

/** One first call, then up to three retries. */
export const MAX_ATTEMPTS = 4;
export const BACKOFF_BASE_MS = 2000;
export const BACKOFF_MAX_MS = 60_000;
export const PROVIDER_TIMEOUT_MS = 90_000;
/** Finished jobs kept for the status route. */
const FINISHED_JOBS_KEPT = 200;

export interface AiImageOptions {
  /** Default: Gemini. Tests pass the fake provider. */
  providers?: ImageProvider[];
  /** Encrypts the API key at rest. Default `KILO_SECRET_KEY`; no key can be saved without it. */
  secret?: string;
  /** Injectable backoff wait. */
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}

export interface AiImageLog {
  warn(obj: Record<string, unknown>, msg: string): void;
}

export class AiImageRefusal extends Error {
  constructor(readonly code: AiImageError) {
    super(code);
  }
}

interface Job extends AiImageJob {
  storeId: string;
  /** Source hash of an automatic job, to allow a later retry when it could not be tried. */
  autoKey?: string;
}

/** YYYY-MM-DD of an instant in Europe/Paris. */
export function parisDay(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ms);
}

const sleepFor = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });

/** The prompt input of an eligible target, or why nothing may be generated for it. */
function eligible(
  source: StorefrontSource,
  target: AiImageTarget,
  id: string,
  nowMs: number,
): ImagePromptInput | AiImageError {
  const published = (productId: string) => source.online[productId]?.value.published === true;
  if (target === 'product') {
    const input = productImageInput(source, id);
    if (!input) return 'not_found';
    if (!published(id)) return 'not_published';
    return personalImageId(source, id) ? 'has_personal_image' : input;
  }
  const offer = source.offers[id]?.value;
  const input = basketImageInput(source, id);
  if (!offer || offer.kind !== 'basket' || !input) return 'not_found';
  if (Date.parse(offer.validTo) <= nowMs || !offer.items.every((i) => published(i.productId)))
    return 'not_published';
  return offer.imageId ? 'has_personal_image' : input;
}

export class AiImageService {
  private readonly providers: Map<string, ImageProvider>;
  private readonly box: SecretBox | undefined;
  private readonly sleep: NonNullable<AiImageOptions['sleep']>;
  private readonly abort = new AbortController();
  private readonly jobs = new Map<string, Job>();
  private readonly pending: Job[] = [];
  private worker: Promise<void> | undefined;
  private triggers: Promise<void> = Promise.resolve();
  /** Source hash already tried automatically, per target: a failure is not retried in a loop. */
  private readonly autoTried = new Map<string, string>();

  constructor(
    private readonly repo: ServerEventRepository,
    private readonly projections: StorefrontProjections,
    private readonly now: () => number,
    private readonly log: AiImageLog,
    options: AiImageOptions = {},
  ) {
    this.providers = new Map((options.providers ?? [geminiProvider()]).map((p) => [p.id, p]));
    this.box = secretBox(options.secret ?? process.env.KILO_SECRET_KEY);
    this.sleep = options.sleep ?? sleepFor;
  }

  /* ---- settings and key ---- */

  settings(storeId: string): Promise<AiImageSettings> {
    return this.projections.with(storeId, (p) => ({
      ...(p.source.aiSettings?.value ?? DEFAULT_AI_SETTINGS),
    }));
  }

  /** Writes `storefront.ai_settings_set` when something changes. The caller validated the input. */
  async saveSettings(storeId: string, settings: AiImageSettings): Promise<AiImageSettings> {
    if (!this.providers.has(settings.provider)) throw new AiImageRefusal('unknown_provider');
    const current = await this.projections.with(storeId, (p) => p.source.aiSettings?.value);
    const same =
      current &&
      (['enabled', 'provider', 'model', 'dailyCap'] as const).every(
        (k) => current[k] === settings[k],
      );
    if (!same) {
      await appendServerEvent(this.repo, storeId, 'storefront.ai_settings_set', settings, this.now);
      this.projections.markDirty(storeId);
      this.retryAutomatic(storeId);
    }
    return settings;
  }

  async saveKey(storeId: string, apiKey: string, by: string): Promise<void> {
    if (!this.box) throw new AiImageRefusal('secret_unset');
    await this.repo.saveAiKey(storeId, this.box.seal(apiKey, storeId), this.now(), by);
    this.retryAutomatic(storeId);
  }

  /** The manager changed the key or the settings: automatic jobs that failed may run again. */
  private retryAutomatic(storeId: string): void {
    for (const k of this.autoTried.keys())
      if (k.startsWith(`${storeId}|`)) this.autoTried.delete(k);
    this.notify(storeId, []);
  }

  async removeKey(storeId: string, by: string): Promise<void> {
    await this.repo.saveAiKey(storeId, null, this.now(), by);
  }

  private async apiKey(storeId: string): Promise<string> {
    const sealed = await this.repo.getAiKey(storeId);
    if (sealed === undefined) throw new AiImageRefusal('no_key');
    if (!this.box) throw new AiImageRefusal('secret_unset');
    const key = this.box.open(sealed, storeId);
    if (key === undefined) throw new AiImageRefusal('key_unreadable');
    return key;
  }

  async testKey(storeId: string): Promise<void> {
    const apiKey = await this.apiKey(storeId);
    const settings = await this.settings(storeId);
    const provider = this.providers.get(settings.provider);
    if (!provider) throw new AiImageRefusal('unknown_provider');
    await provider.testKey({
      model: settings.model,
      apiKey,
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
  }

  async status(storeId: string): Promise<AiImagesStatus> {
    const stale = await this.projections.with(storeId, (p) => staleGeneratedTargets(p.source));
    return {
      settings: await this.settings(storeId),
      providers: [...this.providers.keys()],
      secretConfigured: this.box !== undefined,
      keySaved: (await this.repo.getAiKey(storeId)) !== undefined,
      usedToday: await this.repo.countAiAttempts(storeId, parisDay(this.now())),
      stale,
      jobs: [...this.jobs.values()]
        .filter((j) => j.storeId === storeId)
        .map(({ target, id, state, error }) => ({
          target,
          id,
          state,
          ...(error ? { error } : {}),
        })),
    };
  }

  /* ---- manager requests ---- */

  /** Refuses at once what can never run; returns how many more the cap allows. */
  private async ready(storeId: string): Promise<number> {
    const settings = await this.settings(storeId);
    if (!settings.enabled) throw new AiImageRefusal('ai_disabled');
    if (!this.providers.has(settings.provider)) throw new AiImageRefusal('unknown_provider');
    await this.apiKey(storeId);
    const used = await this.repo.countAiAttempts(storeId, parisDay(this.now()));
    // A queued job has not been counted yet; a running one has.
    const waiting = this.pending.filter((j) => j.storeId === storeId).length;
    return Math.max(0, settings.dailyCap - used - waiting);
  }

  /** « Générer » or « Régénérer » on one product or basket. */
  async request(storeId: string, target: AiImageTarget, id: string): Promise<number> {
    const left = await this.ready(storeId);
    const found = await this.projections.with(storeId, (p) =>
      eligible(p.source, target, id, this.now()),
    );
    if (typeof found === 'string') throw new AiImageRefusal(found);
    if (this.active(storeId, target, id)) return 0;
    if (left === 0) throw new AiImageRefusal('daily_cap_reached');
    this.enqueue({ storeId, target, id, state: 'queued' });
    return 1;
  }

  /** « Générer les images manquantes »: published targets without an image, and stale baskets. */
  async requestMissing(storeId: string): Promise<{ queued: number; skippedForCap: number }> {
    const left = await this.ready(storeId);
    const targets = await this.projections.with(storeId, async (p) => {
      const stale = new Set((await staleGeneratedTargets(p.source)).offerIds);
      const usable = (target: AiImageTarget, id: string) =>
        typeof eligible(p.source, target, id, this.now()) !== 'string';
      return [
        ...Object.keys(p.source.products)
          .sort()
          .filter((id) => !effectiveImage(p.source, id) && usable('product', id))
          .map((id) => ({ target: 'product' as const, id })),
        ...Object.keys(p.source.offers)
          .sort()
          .filter(
            (id) => (!effectiveOfferImage(p.source, id) || stale.has(id)) && usable('offer', id),
          )
          .map((id) => ({ target: 'offer' as const, id })),
      ];
    });
    const fresh = targets.filter((t) => !this.active(storeId, t.target, t.id));
    if (fresh.length > 0 && left === 0) throw new AiImageRefusal('daily_cap_reached');
    for (const t of fresh.slice(0, left)) this.enqueue({ storeId, ...t, state: 'queued' });
    return {
      queued: Math.min(left, fresh.length),
      skippedForCap: Math.max(0, fresh.length - left),
    };
  }

  /* ---- automatic triggers ---- */

  /**
   * Called after the store's log changed. Queues an image for a product just published without
   * one, and for stale baskets (décision provisoire P1). Never throws, never awaited by a push.
   */
  notify(storeId: string, added: readonly KiloEvent[]): void {
    this.triggers = this.triggers
      .then(() => this.trigger(storeId, added))
      .catch((err: unknown) => {
        this.log.warn({ storeId, error: (err as Error).name }, 'ai image trigger failed');
      });
  }

  private async trigger(storeId: string, added: readonly KiloEvent[]): Promise<void> {
    const published = new Set<string>();
    for (const e of added) {
      if (e.type === 'storefront.product_set') published.add(e.payload.settings.productId);
      else if (e.type === 'product.created') published.add(e.payload.product.id);
    }
    const settings = await this.settings(storeId);
    if (!settings.enabled || (await this.repo.getAiKey(storeId)) === undefined) return;
    const wanted = await this.projections.with(storeId, async (p) => {
      const targets: { target: AiImageTarget; id: string; hash: string }[] = [];
      const add = async (target: AiImageTarget, id: string) => {
        const input = eligible(p.source, target, id, this.now());
        if (typeof input !== 'string')
          targets.push({ target, id, hash: await imageSourceHash(input) });
      };
      for (const id of published) if (!effectiveImage(p.source, id)) await add('product', id);
      for (const id of (await staleGeneratedTargets(p.source)).offerIds) await add('offer', id);
      return targets;
    });
    for (const { target, id, hash } of wanted) {
      const autoKey = `${storeId}|${target}|${id}`;
      if (this.autoTried.get(autoKey) === hash || this.active(storeId, target, id)) continue;
      this.autoTried.set(autoKey, hash);
      this.enqueue({ storeId, target, id, state: 'queued', autoKey });
    }
  }

  /* ---- queue ---- */

  private key(storeId: string, target: AiImageTarget, id: string): string {
    return `${storeId}|${target}|${id}`;
  }

  private active(storeId: string, target: AiImageTarget, id: string): boolean {
    const state = this.jobs.get(this.key(storeId, target, id))?.state;
    return state === 'queued' || state === 'running';
  }

  private enqueue(job: Job): void {
    const key = this.key(job.storeId, job.target, job.id);
    this.jobs.delete(key);
    this.jobs.set(key, job);
    for (const [k, j] of this.jobs) {
      if (this.jobs.size <= FINISHED_JOBS_KEPT) break;
      if (j.state === 'done' || j.state === 'failed') this.jobs.delete(k);
    }
    this.pending.push(job);
    this.worker ??= this.drain();
  }

  private async drain(): Promise<void> {
    // Let the caller finish queuing before the first job starts.
    await Promise.resolve();
    for (let job = this.pending.shift(); job; job = this.pending.shift()) {
      if (this.abort.signal.aborted) break;
      job.state = 'running';
      try {
        await this.run(job);
        job.state = 'done';
      } catch (err) {
        this.fail(job, err);
      }
    }
    this.worker = undefined;
  }

  private fail(job: Job, err: unknown): void {
    const code: AiImageError =
      err instanceof ProviderError || err instanceof AiImageRefusal ? err.code : 'internal';
    job.state = 'failed';
    job.error = code;
    // Names and codes only: never a provider message, which could quote the request or the key.
    this.log.warn(
      {
        storeId: job.storeId,
        target: job.target,
        id: job.id,
        code,
        ...(code === 'internal' ? { error: (err as Error).name } : {}),
      },
      'ai image generation failed',
    );
    // Not tried at all: a later change may queue it again.
    const notTried = ['daily_cap_reached', 'no_key', 'ai_disabled', 'secret_unset'];
    if (job.autoKey && notTried.includes(code)) this.autoTried.delete(job.autoKey);
    // A bad key or model fails every job alike: do not spend the daily cap on the rest.
    if (code === 'auth' || code === 'model') {
      for (let i = this.pending.length - 1; i >= 0; i--) {
        const other = this.pending[i]!;
        if (other.storeId !== job.storeId) continue;
        other.state = 'failed';
        other.error = code;
        if (other.autoKey) this.autoTried.delete(other.autoKey);
        this.pending.splice(i, 1);
      }
    }
  }

  private async run(job: Job): Promise<void> {
    const { storeId, target, id } = job;
    const settings = await this.settings(storeId);
    if (!settings.enabled) throw new AiImageRefusal('ai_disabled');
    const provider = this.providers.get(settings.provider);
    if (!provider) throw new AiImageRefusal('unknown_provider');
    // Checked again here: the product may have been unpublished or photographed meanwhile.
    const input = await this.projections.with(storeId, (p) => {
      const found = eligible(p.source, target, id, this.now());
      return typeof found === 'string' ? found : structuredClone(found);
    });
    if (typeof input === 'string') throw new AiImageRefusal(input);
    const apiKey = await this.apiKey(storeId);
    const prompt = buildImagePrompt(input);
    const day = parisDay(this.now());
    if (!(await this.repo.reserveAiAttempt(storeId, day, settings.dailyCap, this.now())))
      throw new AiImageRefusal('daily_cap_reached');

    const image = await this.generate(provider, { prompt, model: settings.model, apiKey });
    const info = detectImage(image.bytes);
    if (!info || image.bytes.length > IMAGE_MAX_BYTES) throw new ProviderError('invalid_image');
    const saved = await this.repo.saveImage({
      id: randomUUID(),
      sha256: createHash('sha256').update(image.bytes).digest('hex'),
      contentType: info.contentType,
      bytes: image.bytes,
      width: info.width,
      height: info.height,
      createdAt: this.now(),
      createdBy: SERVER_DEVICE_ID,
    });
    // A personal photo added meanwhile still wins (decision 4, `effectiveImage`).
    await appendServerEvent(
      this.repo,
      storeId,
      target === 'product' ? 'product.image_generated' : 'offer.image_generated',
      {
        targetId: id,
        imageId: saved.id,
        provider: provider.id,
        model: settings.model,
        promptHash: await imagePromptHash(prompt),
        sourceHash: await imageSourceHash(input),
      },
      this.now,
    );
    this.projections.markDirty(storeId);
    // The basket may have changed while generating.
    this.notify(storeId, []);
  }

  private async generate(
    provider: ImageProvider,
    input: { prompt: string; model: string; apiKey: string },
  ): Promise<GeneratedBytes> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await provider.generate({
          ...input,
          signal: AbortSignal.any([this.abort.signal, AbortSignal.timeout(PROVIDER_TIMEOUT_MS)]),
        });
      } catch (err) {
        if (!(err instanceof ProviderError) || !err.retryable) throw err;
        if (attempt >= MAX_ATTEMPTS || this.abort.signal.aborted) throw err;
        const backoff = BACKOFF_BASE_MS * 2 ** (attempt - 1);
        await this.sleep(
          Math.min(BACKOFF_MAX_MS, Math.max(backoff, err.retryAfterMs ?? 0)),
          this.abort.signal,
        );
        if (this.abort.signal.aborted) throw err;
      }
    }
  }

  /** Resolves when every trigger and queued job is finished (tests, shutdown). */
  async idle(): Promise<void> {
    for (;;) {
      const seen = this.triggers;
      await seen;
      await this.worker;
      if (seen === this.triggers && !this.worker) return;
    }
  }

  async close(): Promise<void> {
    this.abort.abort();
    this.pending.length = 0;
    await this.idle();
  }
}
