import { assertSecureServerUrl } from '@kilo/db';
import { normalizeServerUrl } from '../../app/serverUrl';

/** The paired server origin (no trailing slash), or null when unpaired or the address is unusable. */
export function serverBase(settings: { url: string; token: string }): string | null {
  if (settings.token === '' || settings.url === '') return null;
  const base = normalizeServerUrl(settings.url);
  if (base === null) return null;
  try {
    assertSecureServerUrl(base);
  } catch {
    return null;
  }
  return base;
}

/** Public URL of an uploaded image (D6). */
export const imageUrl = (base: string | null, imageId: string | undefined): string | undefined =>
  base !== null && imageId ? `${base}/v1/public/images/${encodeURIComponent(imageId)}` : undefined;

/** Where the store site is served on the store network (D4). */
export const storeSiteUrl = (base: string): string => `${base}/boutique/`;
