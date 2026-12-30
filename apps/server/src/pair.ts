/** CLI: `pnpm --filter @kilo/server pair -- --store store-1 [--device id] [--label text]`. */
import { pathToFileURL } from 'node:url';

export interface PairArgs {
  store: string;
  device?: string;
  label?: string;
  url: string;
}

export function parsePairArgs(argv: string[], env: Record<string, string | undefined>): PairArgs {
  const flags = new Map<string, string>();
  const rest = argv.filter((a) => a !== '--');
  for (let i = 0; i < rest.length; i += 2) {
    const k = rest[i]!;
    const v = rest[i + 1];
    if (!k.startsWith('--') || v === undefined) throw new Error(`Unexpected argument: ${k}`);
    flags.set(k.slice(2), v);
  }
  const store = flags.get('store');
  if (!store) throw new Error('Usage: pair --store <storeId> [--device <id>] [--label <text>]');
  return {
    store,
    ...(flags.has('device') ? { device: flags.get('device')! } : {}),
    ...(flags.has('label') ? { label: flags.get('label')! } : {}),
    url: flags.get('url') ?? env.KILO_SERVER_URL ?? `http://localhost:${env.PORT ?? 3000}`,
  };
}

/**
 * `fetch` quotes the header or the URL it rejects, so both are checked first with messages that
 * never include the value (K-PLT-159).
 */
function checkRequestSecrets(url: string, adminToken: string): void {
  try {
    new Headers({ authorization: `Bearer ${adminToken}` });
  } catch {
    throw new Error(
      'KILO_ADMIN_TOKEN : valeur invalide. Attendu : un jeton sur une seule ligne, sans caractère ' +
        'spécial.',
    );
  }
  let parsed: URL | undefined;
  try {
    parsed = new URL(url);
  } catch {
    parsed = undefined;
  }
  if (!parsed || !/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error(
      'KILO_SERVER_URL ou --url : adresse invalide. Attendu : http://hote:port, sans identifiants.',
    );
  }
}

export async function runPair(
  args: PairArgs,
  adminToken: string | undefined,
  fetchFn: typeof fetch = fetch,
): Promise<{ code: string; expiresAt: string }> {
  if (!adminToken)
    throw new Error('KILO_ADMIN_TOKEN : non défini. Indiquez le jeton admin du serveur.');
  checkRequestSecrets(args.url, adminToken);
  const res = await fetchFn(`${args.url.replace(/\/+$/, '')}/admin/pairing-codes`, {
    method: 'POST',
    headers: { authorization: `Bearer ${adminToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      storeId: args.store,
      ...(args.device ? { deviceId: args.device } : {}),
      ...(args.label ? { label: args.label } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as { code: string; expiresAt: string };
}

// A hand-built `file://` string never matches on Windows (backslashes) or escaped characters.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = parsePairArgs(process.argv.slice(2), process.env);
    const { code, expiresAt } = await runPair(args, process.env.KILO_ADMIN_TOKEN);
    console.log(`Pairing code: ${code}\nExpires: ${expiresAt} (single use)`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
}
