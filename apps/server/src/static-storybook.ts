// Serves the built design-system Storybook at `/storybook/` (K-PLT-150), like the store at
// `/boutique/`. Public and read-only. `KILO_STORYBOOK=0` hides it.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { registerStaticSite } from './static-store.js';

export const STORYBOOK_MOUNT = '/storybook/';
export const STORYBOOK_NOT_INSTALLED_TEXT = "Le design system n'est pas disponible sur ce serveur.";

/** `KILO_STORYBOOK`: `0`/`false` hides it; unset, empty, `1`/`true` serves it. Else throws. */
export function parseStorybookSwitch(raw: string | undefined): boolean {
  const v = raw?.trim().toLowerCase();
  if (!v || v === '1' || v === 'true') return true;
  if (v === '0' || v === 'false') return false;
  throw new Error('KILO_STORYBOOK must be 1, true, 0 or false');
}

/**
 * Candidate directories, first existing one wins: the explicit option, `KILO_STORYBOOK_DIR`,
 * `storybook/` next to the packaged `dist/`, then the dev build `apps/desktop/dist/storybook`
 * (`node scripts/build-storybook.mjs`, base `/storybook/`). `null` turns it off.
 */
export function storybookDirCandidates(
  option: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
  moduleUrl: string = import.meta.url,
): string[] {
  if (option === null) return [];
  const explicit = option || env.KILO_STORYBOOK_DIR;
  if (explicit) return [resolve(explicit)];
  // Default locations only when the module is a real file (not under a bundler or jsdom).
  if (!moduleUrl.startsWith('file:')) return [];
  try {
    return ['../storybook/', '../../desktop/dist/storybook/'].map((p) =>
      resolve(fileURLToPath(new URL(p, moduleUrl))),
    );
  } catch {
    return [];
  }
}

export function registerStaticStorybook(app: FastifyInstance, candidates: readonly string[]): void {
  registerStaticSite(app, {
    mount: STORYBOOK_MOUNT,
    candidates,
    notInstalledText: STORYBOOK_NOT_INSTALLED_TEXT,
    // Only `assets/*` carries content hashes. The pages, the manager bundles and the story index
    // keep their names across releases: a cached copy would point at assets that are gone.
    revalidate: (path) => !path.startsWith('assets/'),
  });
}
