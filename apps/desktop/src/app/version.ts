import { KILO_SOFTWARE_VERSION } from '@kilo/db';

// Injected at build time by the desktop build config (vite `define`, from the root package.json).
declare const __KILO_VERSION__: string | undefined;

/** Software version shown on receipts and written in the JET: the build version, else the db constant. */
export const SOFTWARE_VERSION: string =
  typeof __KILO_VERSION__ !== 'undefined' && __KILO_VERSION__
    ? __KILO_VERSION__
    : KILO_SOFTWARE_VERSION;
