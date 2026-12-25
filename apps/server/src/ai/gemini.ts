// Google Gemini adapter over plain `fetch` (Generative Language API v1beta, `generateContent`).
// The request shape follows the API discovery document (revision 20261223). It has not been run
// against the live API: that needs a key.
import {
  ProviderError,
  type GenerateImageInput,
  type GeneratedBytes,
  type ImageProvider,
} from './provider.js';

/**
 * Décision provisoire: placeholder for the human to set. The model is a setting
 * (`storefront.ai_settings_set.model`); this is only the value before the first save.
 */
export const GEMINI_DEFAULT_IMAGE_MODEL = 'gemini-2.5-flash-image';

export const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

/** A model id is one path segment: nothing that could change the URL. */
const MODEL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
/** A 1K image in base64 is a few MB; anything far beyond that is not an answer we asked for. */
const RESPONSE_MAX_BYTES = 16 * 1024 * 1024;

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

async function readJson(res: Response): Promise<unknown> {
  try {
    const text = await res.text();
    return text.length > RESPONSE_MAX_BYTES ? undefined : (JSON.parse(text) as unknown);
  } catch {
    return undefined;
  }
}

function retryAfterMs(res: Response): number | undefined {
  const raw = res.headers.get('retry-after');
  return raw !== null && /^\d{1,6}$/.test(raw) ? Number(raw) * 1000 : undefined;
}

async function failure(res: Response): Promise<ProviderError> {
  const body = await readJson(res);
  const error = isObj(body) && isObj(body.error) ? body.error : {};
  // Google answers 400, not 401, to an unknown key.
  const badKey = list(error.details).some((d) => isObj(d) && d.reason === 'API_KEY_INVALID');
  const s = res.status;
  const code =
    s === 401 || s === 403 || badKey
      ? 'auth'
      : s === 404
        ? 'model'
        : s === 429
          ? 'rate_limited'
          : s >= 500
            ? 'provider_error'
            : 'rejected';
  return new ProviderError(code, s, retryAfterMs(res));
}

/** The first inline image of a `GenerateContentResponse`, else `rejected` (blocked or text only). */
function imageOf(body: unknown): GeneratedBytes {
  for (const c of list(isObj(body) ? body.candidates : undefined)) {
    const content = isObj(c) && isObj(c.content) ? c.content : {};
    for (const part of list(content.parts)) {
      // `thought` parts are drafts of the model, not the answer.
      if (!isObj(part) || part.thought === true || !isObj(part.inlineData)) continue;
      const { data, mimeType } = part.inlineData;
      if (typeof data !== 'string' || typeof mimeType !== 'string') continue;
      const bytes = new Uint8Array(Buffer.from(data, 'base64'));
      if (bytes.length > 0) return { bytes, mimeType };
    }
  }
  throw new ProviderError('rejected', 200);
}

export function geminiProvider(
  options: { fetch?: typeof fetch; baseUrl?: string } = {},
): ImageProvider {
  const base = options.baseUrl ?? GEMINI_BASE_URL;

  async function call(
    path: string,
    apiKey: string,
    init: { method: string; body?: string; signal?: AbortSignal },
  ): Promise<Response> {
    let res: Response;
    try {
      res = await (options.fetch ?? fetch)(`${base}/${path}`, {
        method: init.method,
        // The key travels in a header, never in the URL, and never follows a redirect.
        headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
        redirect: 'error',
        ...(init.body ? { body: init.body } : {}),
        ...(init.signal ? { signal: init.signal } : {}),
      });
    } catch {
      // The cause is dropped: it may quote the request.
      throw new ProviderError('provider_error');
    }
    if (!res.ok) throw await failure(res);
    return res;
  }

  const modelPath = (model: string): string => {
    if (!MODEL.test(model)) throw new ProviderError('model');
    return `models/${model}`;
  };

  return {
    id: 'gemini',
    async generate({ prompt, model, apiKey, signal }: GenerateImageInput) {
      const res = await call(`${modelPath(model)}:generateContent`, apiKey, {
        method: 'POST',
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ['IMAGE'],
            // JPEG keeps a 1K image well under the 2 MB storefront limit (no resizing here).
            responseFormat: {
              image: { mimeType: 'IMAGE_JPEG', aspectRatio: 'ASPECT_RATIO_ONE_BY_ONE' },
            },
          },
        }),
        ...(signal ? { signal } : {}),
      });
      return imageOf(await readJson(res));
    },
    async testKey({ model, apiKey, signal }) {
      await call(modelPath(model), apiKey, { method: 'GET', ...(signal ? { signal } : {}) });
    },
  };
}
