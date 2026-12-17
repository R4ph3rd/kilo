import { isLanHost } from '@kilo/db';

/**
 * True when the address is plain `http://` to a non-localhost store-LAN host (see `isLanHost`
 * in `@kilo/db`). Drives the M6-6 provisional notice.
 */
export function isPlainHttpLan(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return false;
  }
  if (url.protocol !== 'http:') return false;
  const host = url.hostname.toLowerCase().replace(/\.+$/, '');
  if (host === 'localhost' || host === '[::1]' || /^127\./.test(host)) return false;
  return isLanHost(host);
}
