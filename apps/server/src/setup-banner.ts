/** Console lines of setup mode. The installer is a screen of the Kilo app, not a web page. */
export function setupModeBanner(opts: {
  port: number;
  token: string;
  addresses: string[];
}): string[] {
  const urls = (opts.addresses.length > 0 ? opts.addresses : ['localhost']).map(
    (a) => `http://${a}:${opts.port}`,
  );
  return [
    'Kilo setup mode. Open the Kilo app and choose « Installer le serveur du magasin » on the first screen.',
    `Server address to enter: ${urls.join(' or ')}`,
    `Setup token (one time, keep it private): ${opts.token}`,
  ];
}
