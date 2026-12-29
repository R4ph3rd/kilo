// Serves the built design-system Storybook at `/storybook/` (K-PLT-150), like the store at
// `/boutique/`. Public and read-only. `KILO_STORYBOOK=0` hides it.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { registerStaticSite } from './static-store.js';

export const STORYBOOK_MOUNT = '/storybook/';
export const STORYBOOK_NOT_INSTALLED_TEXT = "Le design system n'est pas disponible sur ce serveur.";

const STORYBOOK_ON = ['1', 'true', 'on', 'oui', 'yes'];
const STORYBOOK_OFF = ['0', 'false', 'off', 'non', 'no'];

export const STORYBOOK_SWITCH_MESSAGE =
  `KILO_STORYBOOK : valeur non reconnue, le serveur ne démarre pas. Valeurs acceptées : ` +
  `${STORYBOOK_ON.join(', ')} (ou vide) pour afficher le design system, ` +
  `${STORYBOOK_OFF.join(', ')} pour le masquer.`;

/**
 * `KILO_STORYBOOK`, trimmed and case-insensitive: unset, empty or an "on" value serves Storybook,
 * an "off" value hides it. Anything else throws, so a typo never leaves it public by accident.
 */
export function parseStorybookSwitch(raw: string | undefined): boolean {
  const v = raw?.trim().toLowerCase();
  if (!v || STORYBOOK_ON.includes(v)) return true;
  if (STORYBOOK_OFF.includes(v)) return false;
  throw new Error(STORYBOOK_SWITCH_MESSAGE);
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
