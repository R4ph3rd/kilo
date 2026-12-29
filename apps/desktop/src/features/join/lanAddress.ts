import { isLanHost } from '@kilo/core';
import { discoverServers, serverUrls } from './discovery';

const isLoopback = (hostname: string): boolean =>
  hostname === 'localhost' || hostname === '[::1]' || /^127\./.test(hostname);

/** A server answer is checked before it goes on screen or in a QR: http, store network only. */
function reachableOnLan(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const { protocol, hostname } = new URL(value);
    return protocol === 'http:' && !isLoopback(hostname) && isLanHost(hostname);
  } catch {
    return false;
  }
}

/**
 * The address another device can use to reach the server this device talks to. The main till talks
 * to its own server over loopback, which means nothing to another device: its LAN address is then
 * the first of `lanUrls` (sent by the server with its codes, K-PLT-174), else the one of the
 * server's own announce (same port, older servers). Null when it cannot be told apart for sure.
 */
export async function lanAddress(base: string, lanUrls?: unknown): Promise<string | null> {
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return null;
  }
  if (!isLoopback(url.hostname)) return base;
  const told = Array.isArray(lanUrls) ? lanUrls.find(reachableOnLan) : undefined;
  if (told !== undefined) return told;
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
  const same = (await discoverServers()).filter((s) => s.port === port);
  return same.length === 1 ? (serverUrls(same[0]!)[0] ?? null) : null;
}
