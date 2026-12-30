// Environment variables whose invalid value stops the server at startup (K-PLT-153). Each parser
// throws a one-line French message that names its variable; `main.ts` prints it without a stack.
// The message never quotes the value, in whole or in part (K-PLT-159): several of them are secrets.
import Fastify from 'fastify';
import pg from 'pg';
import { parseTrustProxy } from './app.js';
import { DeviceTokens } from './auth.js';
import { parseRetentionMonths } from './erasure.js';
import { parseHostedMode } from './hosted.js';
import { parseStorybookSwitch } from './static-storybook.js';
import { parseOrderTokenSecret } from './status-token.js';

export interface StartupEnv {
  storybook: boolean;
  hosted: boolean;
  retentionMonths: number;
  orderTokenSecret: string | undefined;
  tokens: DeviceTokens;
  trustProxy: boolean | number | string[];
  /** `PORT`; undefined when unset (the config file, else 3000, then applies). */
  port: number | undefined;
}

export const TRUST_PROXY_MESSAGE =
  'KILO_TRUST_PROXY : valeur non reconnue, le serveur ne démarre pas. Valeurs acceptées : true, ' +
  'false, un nombre de relais, ou une liste d’adresses IP ou de plages CIDR séparées par des ' +
  'virgules (ou laissez vide).';

export const PORT_MESSAGE =
  'PORT : valeur non reconnue, le serveur ne démarre pas. Indiquez un numéro de port de 0 à 65535.';

export const databaseUrlMessage = (name: string): string =>
  `${name} : adresse invalide, le serveur ne démarre pas. Attendu : ` +
  'postgres://utilisateur:motdepasse@hote:5432/base (caractères spéciaux du mot de passe encodés ' +
  'en %XX).';

function readTrustProxy(raw: string | undefined): boolean | number | string[] {
  const value = parseTrustProxy(raw);
  if (Array.isArray(value)) {
    // Fastify compiles the address list when it is created: the same check as at startup. A whole
    // instance, once, because its compiler (`@fastify/proxy-addr`) is not a dependency of ours.
    try {
      Fastify({ trustProxy: value });
    } catch {
      throw new Error(TRUST_PROXY_MESSAGE);
    }
  }
  return value;
}

/** Same conversion as before (`Number`), limited to what `listen` accepts. */
function readPort(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(PORT_MESSAGE);
  return port;
}

/** The `pg` client parses the URL when it is created, without connecting. */
function checkDatabaseUrl(name: string, raw: string | undefined): void {
  if (!raw) return;
  let unparsable = false;
  try {
    new pg.Client({ connectionString: raw });
  } catch (err) {
    // A missing certificate file (`sslrootcert=...`) keeps its own message.
    if ((err as NodeJS.ErrnoException).syscall) throw err;
    unparsable = true;
  }
  // Thrown outside the catch: no `cause`, which could quote the URL.
  if (unparsable) throw new Error(databaseUrlMessage(name));
}

/** No network access. Throws on the first invalid value. */
export function readStartupEnv(env: NodeJS.ProcessEnv): StartupEnv {
  checkDatabaseUrl('KILO_DATABASE_URL', env.KILO_DATABASE_URL);
  checkDatabaseUrl('KILO_MIGRATION_DATABASE_URL', env.KILO_MIGRATION_DATABASE_URL);
  return {
    storybook: parseStorybookSwitch(env.KILO_STORYBOOK),
    hosted: parseHostedMode(env.KILO_HOSTED),
    retentionMonths: parseRetentionMonths(env.KILO_PII_RETENTION_MONTHS),
    orderTokenSecret: parseOrderTokenSecret(env.KILO_ORDER_TOKEN_SECRET),
    tokens: DeviceTokens.fromEnv(env.KILO_DEVICE_TOKENS),
    trustProxy: readTrustProxy(env.KILO_TRUST_PROXY),
    port: readPort(env.PORT),
  };
}
