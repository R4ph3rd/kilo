// Start switches of the AI image service, read from the environment by `main.ts`.
import { fakeImageProvider } from './fake.js';
import type { AiImageOptions } from './service.js';

/**
 * `KILO_AI_FAKE_PROVIDER=1` replaces every real provider with the fake one (provider id `fake`),
 * so end to end tests run with no call to an image API. Throws when `NODE_ENV=production`.
 */
export function aiOptionsFromEnv(env: NodeJS.ProcessEnv): AiImageOptions | undefined {
  if (env.KILO_AI_FAKE_PROVIDER !== '1') return undefined;
  if (env.NODE_ENV === 'production')
    throw new Error('KILO_AI_FAKE_PROVIDER is refused when NODE_ENV=production');
  return { providers: [fakeImageProvider()] };
}
