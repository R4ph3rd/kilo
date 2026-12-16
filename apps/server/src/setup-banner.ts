/** Private-range rank: 192.168 and 10 first, then 172.16/12, link-local, others last. */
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
}): string[] {
  const lan = opts.addresses
    .map((a, i) => ({ a, i }))
    .sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i)
    .map((x) => `http://${x.a}:${opts.port}`);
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
  lines.push(`Setup token (one time, keep it private): ${opts.token}`);
  return lines;
}
