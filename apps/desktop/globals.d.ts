/** Kilo software version, injected at build time by vite `define` from the root package.json. */
declare const __KILO_VERSION__: string;
/** Build date (UTC day) and short commit, injected at build time by vite `define`. */
declare const __KILO_BUILD__: { date: string; commit: string | null };
