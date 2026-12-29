import { networkInterfaces } from 'node:os';
import { isLanHost } from '@kilo/core';

export interface LanInterface {
  address: string;
  netmask: string;
}

/** Non-internal IPv4 interfaces on the store network. */
export function lanInterfaces(all = networkInterfaces()): LanInterface[] {
  return Object.values(all)
    .flatMap((list) => list ?? [])
    .filter((i) => i.family === 'IPv4' && !i.internal && isLanHost(i.address))
    .map(({ address, netmask }) => ({ address, netmask }));
}

const toInt = (ip: string): number => ip.split('.').reduce((n, o) => n * 256 + Number(o), 0) >>> 0;

export function sameSubnet(i: LanInterface, peer: string): boolean {
  const mask = toInt(i.netmask);
  return (toInt(i.address) & mask) >>> 0 === (toInt(peer) & mask) >>> 0;
}
