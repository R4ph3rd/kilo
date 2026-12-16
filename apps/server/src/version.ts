import { readFileSync } from 'node:fs';

/**
 * Version of the root `package.json` (the Kilo release), read from `dist/` or `src/` which both sit
 * three levels below the repository root.
 */
export function rootPackageVersion(): string | undefined {
  // Packaged server (K-PLT-072): `dist/` sits next to the release `package.json`, outside any repo.
  const own = readVersion('../package.json', 'kilo-server');
  if (own) return own;
  return readVersion('../../../package.json', 'kilo');
}

function readVersion(relative: string, expectedName: string): string | undefined {
  try {
    const pkg = JSON.parse(readFileSync(new URL(relative, import.meta.url), 'utf8')) as {
      name?: unknown;
      version?: unknown;
    };
    if (pkg.name !== expectedName) return undefined;
    return typeof pkg.version === 'string' && pkg.version.length > 0 ? pkg.version : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Sets `KILO_SOFTWARE_VERSION` from the root package.json when it is not already set, so the server
 * and the CLIs need no shell substitution (portable on Windows without WSL).
 */
export function ensureSoftwareVersion(env: NodeJS.ProcessEnv = process.env): void {
  if (env.KILO_SOFTWARE_VERSION) return;
  const version = rootPackageVersion();
  if (version) env.KILO_SOFTWARE_VERSION = version;
  else console.warn('WARNING: root package.json version not readable; archives will record `dev`.');
}
