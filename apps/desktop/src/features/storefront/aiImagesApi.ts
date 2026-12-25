// Manager routes of AI image generation (K-PLT-140). The desktop only calls them: the server writes
// every AI event (decision P2). Offline, a refusal or a bad answer are results, never exceptions.
import type {
  AiImageError,
  AiImageRequest,
  AiImageRequestResult,
  AiImageSettings,
  AiImagesStatus,
} from '@kilo/core';

export type AiFailure = AiImageError | 'unpaired' | 'unreachable' | 'forbidden' | 'invalid';
export type AiResult<T> = { ok: true; value: T } | { ok: false; error: AiFailure };

const SERVER_CODES: readonly string[] = [
  'ai_disabled',
  'no_key',
  'key_unreadable',
  'secret_unset',
  'unknown_provider',
  'daily_cap_reached',
  'not_found',
  'not_published',
  'has_personal_image',
  'auth',
  'model',
  'rate_limited',
  'provider_error',
  'rejected',
  'invalid_image',
  'internal',
] satisfies AiImageError[];

const TIMEOUT_MS = 20_000;
/** The key test waits for the provider, through the server. */
const TEST_TIMEOUT_MS = 100_000;

export interface AiImagesApi {
  status(): Promise<AiResult<AiImagesStatus>>;
  saveSettings(settings: AiImageSettings): Promise<AiResult<AiImageSettings>>;
  saveKey(apiKey: string): Promise<AiResult<{ keySaved: boolean }>>;
  removeKey(): Promise<AiResult<{ keySaved: boolean }>>;
  testKey(): Promise<AiResult<true>>;
  generate(request: AiImageRequest): Promise<AiResult<AiImageRequestResult>>;
}

function failureOf(status: number, code: unknown): AiFailure {
  if (status === 401 || status === 403) return 'forbidden';
  if (typeof code === 'string' && SERVER_CODES.includes(code)) return code as AiImageError;
  if (status === 400) return 'invalid';
  if (status >= 502) return 'unreachable';
  return 'internal';
}

/** A proxy or an older server may answer 200 with something else: that is not a status. */
function isStatus(v: unknown): v is AiImagesStatus {
  const s = v as Partial<AiImagesStatus> | null;
  return !!s?.settings && Array.isArray(s.providers) && Array.isArray(s.jobs);
}

export function createAiImagesApi(opts: {
  base: string;
  token: string;
  storeId: string;
}): AiImagesApi {
  const root = `${opts.base}/v1/stores/${encodeURIComponent(opts.storeId)}/ai-images`;

  async function call<T>(
    method: string,
    path: string,
    body?: unknown,
    timeoutMs = TIMEOUT_MS,
  ): Promise<AiResult<T>> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    try {
      const res = await globalThis.fetch(`${root}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${opts.token}`,
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: abort.signal,
      });
      const answer = (await res.json().catch(() => null)) as unknown;
      if (res.status >= 200 && res.status < 300 && answer !== null) {
        return { ok: true, value: answer as T };
      }
      return { ok: false, error: failureOf(res.status, (answer as { error?: unknown })?.error) };
    } catch {
      return { ok: false, error: 'unreachable' };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async status() {
      const r = await call<unknown>('GET', '');
      if (!r.ok) return r;
      return isStatus(r.value) ? { ok: true, value: r.value } : { ok: false, error: 'internal' };
    },
    saveSettings: (settings) => call('PUT', '/settings', settings),
    saveKey: (apiKey) => call('PUT', '/key', { apiKey }),
    removeKey: () => call('DELETE', '/key'),
    async testKey() {
      const r = await call<{ ok: boolean; error?: unknown }>(
        'POST',
        '/key/test',
        undefined,
        TEST_TIMEOUT_MS,
      );
      if (!r.ok) return r;
      return r.value.ok
        ? { ok: true, value: true }
        : { ok: false, error: failureOf(200, r.value.error) };
    },
    generate: (request) => call('POST', '/generate', request),
  };
}
