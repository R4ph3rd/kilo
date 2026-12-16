/**
 * True when the address is plain `http://` to a non-localhost store-LAN host (private IPv4,
 * link-local, or a `.local` name). Drives the M6-6 provisional notice.
 *
 * TODO(K-PLT-083): replace with `isLanHost` from `@kilo/db` once it is on the base branch.
 */
export function isPlainHttpLan(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return false;
  }
  if (url.protocol !== 'http:') return false;
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return false;
  if (host.endsWith('.local')) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}
