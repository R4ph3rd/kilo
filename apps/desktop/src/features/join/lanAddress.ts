import { discoverServers, serverUrls } from './discovery';

const isLoopback = (hostname: string): boolean =>
  hostname === 'localhost' || hostname === '[::1]' || /^127\./.test(hostname);

/**
 * The address another device can use to reach the server this device talks to. The main till talks
 * to its own server over loopback, which means nothing to another device: its LAN address is then
 * read from the server's own announce (same port). Null when it cannot be told apart for sure.
 */
export async function lanAddress(base: string): Promise<string | null> {
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return null;
  }
  if (!isLoopback(url.hostname)) return base;
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
  const same = (await discoverServers()).filter((s) => s.port === port);
  return same.length === 1 ? (serverUrls(same[0]!)[0] ?? null) : null;
}
