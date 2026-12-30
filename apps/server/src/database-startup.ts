// K-PLT-163: a database URL that cannot be used at startup, as one French line. The line holds the
// host, the port and the error code of `pg`, never the URL, the password or the original message.
import pg from 'pg';
import { errorCode } from './launcher.js';

export class DatabaseStartupError extends Error {
  /** Node errno or PostgreSQL SQLSTATE, read by the desktop launcher (`errorCode`). */
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'DatabaseStartupError';
    this.code = code;
  }
}

/** Where `pg` would connect. Throws when `pg` cannot parse the URL. */
function pgTarget(url: string): string {
  const { host, port } = new pg.Client({ connectionString: url });
  return `${host}:${port}`;
}

/**
 * `host:port`, only when it cannot come from the password (K-PLT-164). A password sits before the
 * `@` that ends the user info, so the address is read from the URL with everything up to the last
 * `@` removed, and shown only if `pg` connects there too. With an unencoded password the two
 * differ: no address. A URL without `@` gets none either (`user:1234` with the `@host` forgotten
 * reads as a host and a port), except a Unix socket path. No parser rule of ours or of `pg` is
 * assumed. Throws when `pg` cannot parse the whole URL.
 */
function address(url: string): string | undefined {
  const target = pgTarget(url);
  const at = url.lastIndexOf('@');
  if (at < 0) return url.startsWith('/') ? target : undefined;
  const scheme = /^[a-z][a-z0-9+.-]*:\/\//i.exec(url)?.[0];
  if (!scheme) return undefined;
  try {
    return pgTarget(scheme + url.slice(at + 1)) === target ? target : undefined;
  } catch {
    return undefined;
  }
}

/** What went wrong, from the `pg` or Node error code; `at` is empty without an address. */
function reason(code: string | null, at: string): string {
  switch (code) {
    case '28P01':
    case '28000':
      return `utilisateur ou mot de passe refusé par la base de données${at}`;
    case '3D000':
      return `la base de données demandée n'existe pas sur le serveur${at}`;
    case 'ECONNREFUSED':
    case 'ENOTFOUND':
      return `serveur de base de données injoignable${at}`;
    default:
      return `connexion à la base de données impossible${at}`;
  }
}

/** `source` names where the URL comes from: a variable, or the config file and its key. */
export function databaseStartupError(
  err: unknown,
  url: string,
  source: string,
): DatabaseStartupError {
  const code = errorCode(err);
  const suffix = code ? ` (code ${code})` : '';
  let target: string | undefined;
  try {
    target = address(url);
  } catch {
    return new DatabaseStartupError(
      `Adresse de base de données invalide, le serveur ne démarre pas. Vérifiez ${source}${suffix}.`,
      code,
    );
  }
  return new DatabaseStartupError(
    `Le serveur ne démarre pas : ${reason(code, target ? ` à ${target}` : '')}${suffix}. ` +
      `Vérifiez ${source}.`,
    code,
  );
}
