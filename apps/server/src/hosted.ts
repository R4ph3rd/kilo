/**
 * K-PLT-146: `KILO_HOSTED=1`, for a server reachable from the internet (shared hosting). The guided
 * installer is off: `/setup/*` is not registered and the server refuses to start without a database
 * rather than opening setup mode to whoever finds the address first.
 */

/**
 * `1`/`true` turns hosted mode on; unset, empty, `0`/`false` leaves it off. Anything else throws, so
 * that a typo stops the server instead of silently leaving the installer open.
 */
export function parseHostedMode(raw: string | undefined): boolean {
  const v = raw?.trim().toLowerCase();
  if (!v || v === '0' || v === 'false') return false;
  if (v === '1' || v === 'true') return true;
  throw new Error(
    'KILO_HOSTED : valeur non reconnue, le serveur ne démarre pas. Valeurs acceptées : 1, true ' +
      'pour le mode hébergé, 0, false (ou vide) sinon.',
  );
}

export const HOSTED_MISSING_DATABASE_MESSAGE = [
  'KILO_HOSTED=1: the database is not configured, the server does not start. Set KILO_DATABASE_URL',
  '(application role) and KILO_MIGRATION_DATABASE_URL (owner role), then redeploy or restart.',
  '',
  "KILO_HOSTED=1 : la base de données n'est pas configurée, le serveur ne démarre pas. Définissez",
  'KILO_DATABASE_URL (compte application) et KILO_MIGRATION_DATABASE_URL (compte propriétaire),',
  'puis redéployez ou relancez.',
].join('\n');
