// Puts the published site together in _site/: the prebuilt store, your site/ folder and the server
// address (environment variable KILO_API_URL; empty: demonstration mode). Node built-ins only.
import { cpSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const url = (process.env.KILO_API_URL ?? '').trim();
if (url && !url.startsWith('https://')) {
  console.error('KILO_API_URL doit commencer par https://');
  process.exit(1);
}
const config = url ? { apiBaseUrl: url } : { apiBaseUrl: '', demo: true };

rmSync(at('_site'), { recursive: true, force: true });
cpSync(at('dist'), at('_site'), { recursive: true });
cpSync(at('site'), at('_site/site'), { recursive: true });
writeFileSync(at('_site/config.json'), `${JSON.stringify(config)}\n`);
console.log(`Site prêt dans _site/ (${url ? `serveur ${url}` : 'mode démonstration'}).`);
