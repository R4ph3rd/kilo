import { isLanHost } from '@kilo/core';
import { storeUrlLines } from './static-store.js';

/** Private-range rank: 192.168 and 10 first, then 172.16/12, others, link-local last. */
function rank(a: string): number {
  if (a.startsWith('192.168.')) return 0;
  if (a.startsWith('10.')) return 1;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(a)) return 2;
  if (a.startsWith('169.254.')) return 4;
  return 3;
}

/** Console lines of setup mode. The installer is a screen of the Kilo app, not a web page. */
export function setupModeBanner(opts: {
  port: number;
  token: string;
  addresses: string[];
  /** True when the built store is installed: its LAN URL is listed (M8). */
  storeAvailable?: boolean;
}): string[] {
  const sorted = opts.addresses
    .map((a, i) => ({ a, i }))
    .sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i);
  // Only store-LAN addresses are usable over plain http (isLanHost, M6-6). Other non-internal
  // addresses (CGNAT / Tailscale, public) need https, so they are listed apart and not as usable.
  const lan = sorted.filter((x) => isLanHost(x.a)).map((x) => `http://${x.a}:${opts.port}`);
  const other = sorted.filter((x) => !isLanHost(x.a)).map((x) => x.a);
  const lines = [
    'Kilo setup mode. Open the Kilo app and choose « Installer le serveur du magasin » on the first screen.',
    `Server address to enter on this computer (ce poste): http://localhost:${opts.port}`,
  ];
  if (lan.length > 0) {
    lines.push('Addresses on the network, for the other tills:');
    for (const u of lan) lines.push(`  ${u}`);
    lines.push(
      'On another till, use the address of the store network (usually 192.168.x.x or 10.x.x.x), not a virtual or VPN adapter.',
    );
  }
  if (other.length > 0) {
    lines.push('Other addresses of this computer (https required, plain http is refused):');
    for (const a of other) lines.push(`  ${a} (https requis)`);
  }
  lines.push(
    ...storeUrlLines({
      port: opts.port,
      lanAddresses: sorted.filter((x) => isLanHost(x.a)).map((x) => x.a),
      available: opts.storeAvailable === true,
    }),
  );
  lines.push(`Setup token (one time, keep it private): ${opts.token}`);
  return lines;
}
