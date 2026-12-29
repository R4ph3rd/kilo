import { networkInterfaces } from 'node:os';
import { isLanHost } from '@kilo/core';

/** Non-internal IPv4 addresses of this computer. */
export function localAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((i) => i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

/** Private-range rank: 192.168 and 10 first, then 172.16/12, others, link-local last. */
function rank(a: string): number {
  if (a.startsWith('192.168.')) return 0;
  if (a.startsWith('10.')) return 1;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(a)) return 2;
  if (a.startsWith('169.254.')) return 4;
  return 3;
}

/** Pure. Private ranges first; the given order is kept within a range. */
export function sortByLanRank(addresses: string[]): string[] {
  return [...addresses].sort((x, y) => rank(x) - rank(y));
}

/**
 * Pure. The http URLs another device of the store can use to reach this server: store-LAN
 * addresses only (isLanHost), never loopback, private ranges first. Empty without a LAN address.
 * Shared by the launcher status and the join and mobile pairing code responses (K-PLT-174).
 */
export function lanUrls(addresses: string[], port: number): string[] {
  return sortByLanRank(addresses)
    .filter((a) => isLanHost(a) && !a.startsWith('127.') && a !== '::1' && a !== 'localhost')
    .map((a) => `http://${a}:${port}`);
}
