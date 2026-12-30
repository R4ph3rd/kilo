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

/**
 * `host:port` as `pg` reads the URL. Undefined when an `@` follows the host: a password with an
 * unencoded `/`, `?` or `#` was then cut, and the "host" or "port" would be a piece of it.
 */
function address(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    if (`${parsed.pathname}${parsed.search}${parsed.hash}`.includes('@')) return undefined;
  } catch {
    // Not a URL (Unix socket path): `pg` decides below.
  }
  const { host, port } = new pg.Client({ connectionString: url });
  return `${host}:${port}`;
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
    `Base de données inaccessible, le serveur ne démarre pas : connexion impossible` +
      `${target ? ` à ${target}` : ''}${suffix}. Vérifiez ${source}.`,
    code,
  );
}
