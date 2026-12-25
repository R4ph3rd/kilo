// The Gemini adapter against a stubbed `fetch`: no real call is ever made.
import { describe, expect, it } from 'vitest';
import { GEMINI_DEFAULT_IMAGE_MODEL, geminiProvider } from './ai/gemini';
import { ProviderError } from './ai/provider';

const KEY = 'AIzaSyTEST-not-a-real-key';
const input = { prompt: 'Amandes', model: GEMINI_DEFAULT_IMAGE_MODEL, apiKey: KEY };

function stub(response: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const provider = geminiProvider({
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return response();
    }) as unknown as typeof fetch,
  });
  return { provider, calls };
}
const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });
const failureOf = async (p: Promise<unknown>): Promise<ProviderError> => {
  const err = await p.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(ProviderError);
  return err as ProviderError;
};

describe('Gemini adapter', () => {
  it('asks generateContent for one JPEG image, the key in a header only', async () => {
    const { provider, calls } = stub(() =>
      json(200, {
        candidates: [
          {
            content: {
              parts: [
                { text: 'here' },
                { thought: true, inlineData: { mimeType: 'image/png', data: 'AAAA' } },
                { inlineData: { mimeType: 'image/jpeg', data: '/9j/' } },
              ],
            },
          },
        ],
      }),
    );
    expect(await provider.generate(input)).toEqual({
      bytes: new Uint8Array([0xff, 0xd8, 0xff]),
      mimeType: 'image/jpeg',
    });
    const { url, init } = calls[0]!;
    expect(url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_DEFAULT_IMAGE_MODEL}:generateContent`,
    );
    expect(url).not.toContain(KEY);
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY);
    expect(init.redirect).toBe('error');
    expect(JSON.parse(init.body as string)).toEqual({
      contents: [{ role: 'user', parts: [{ text: 'Amandes' }] }],
      generationConfig: {
        responseModalities: ['IMAGE'],
        responseFormat: {
          image: { mimeType: 'IMAGE_JPEG', aspectRatio: 'ASPECT_RATIO_ONE_BY_ONE' },
        },
      },
    });
  });

  it.each([
    [429, {}, 'rate_limited', true],
    [500, {}, 'provider_error', true],
    [503, {}, 'provider_error', true],
    [400, {}, 'rejected', false],
    [400, { error: { details: [{ reason: 'API_KEY_INVALID' }] } }, 'auth', false],
    [401, {}, 'auth', false],
    [403, {}, 'auth', false],
    [404, {}, 'model', false],
  ])('maps HTTP %i %j to %s', async (status, body, code, retryable) => {
    const { provider } = stub(() => json(status, body, { 'retry-after': '7' }));
    const err = await failureOf(provider.generate(input));
    expect(err).toMatchObject({ code, status, retryable, retryAfterMs: 7000 });
    expect(err.message).not.toContain(KEY);
  });

  it('treats a network failure as retryable without quoting it', async () => {
    const { provider } = stub(() => Promise.reject(new Error(`boom ${KEY}`)));
    const err = await failureOf(provider.generate(input));
    expect(err).toMatchObject({ code: 'provider_error', retryable: true });
    expect(err.message).not.toContain(KEY);
  });

  it('rejects an answer without an image, and a model id that would change the URL', async () => {
    const blocked = stub(() => json(200, { promptFeedback: { blockReason: 'SAFETY' } }));
    expect((await failureOf(blocked.provider.generate(input))).code).toBe('rejected');
    const { provider, calls } = stub(() => json(200, {}));
    for (const model of ['../files', 'a/b', 'm?x=1', '']) {
      expect((await failureOf(provider.generate({ ...input, model }))).code).toBe('model');
    }
    expect(calls).toHaveLength(0);
  });

  it('tests a key by reading the model, without generating', async () => {
    const { provider, calls } = stub(() => json(200, { name: 'models/x' }));
    await provider.testKey({ model: 'x', apiKey: KEY });
    expect(calls[0]!.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/x');
    expect(calls[0]!.init.method).toBe('GET');
  });
});
