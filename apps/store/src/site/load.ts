/** Reads `site/site.config.json` at start, next to the built store: editing it needs no rebuild. */
import { DEFAULT_SITE, type SiteConfig } from './defaults';
import { checkSiteConfigText, formatSiteError, type SiteError } from './validate';

export const SITE_CONFIG_URL = 'site/site.config.json';

export interface LoadedSite {
  config: SiteConfig;
  /** Not empty: the file is invalid and `config` is the default. */
  errors: SiteError[];
}

let logged = false;

/** Test hook: the invalid-configuration message is logged once per page. */
export function resetSiteLog(): void {
  logged = false;
}

/** URL of a validated `images/...` path. */
export const siteAsset = (path: string): string => `site/${path}`;

/** Never throws: no file (or no network) is the default site, silently. */
export async function loadSite(fetchImpl: typeof fetch = fetch): Promise<LoadedSite> {
  const fallback: LoadedSite = { config: DEFAULT_SITE, errors: [] };
  let text: string;
  try {
    const res = await fetchImpl(SITE_CONFIG_URL, { cache: 'no-cache' });
    if (!res.ok) return fallback;
    text = await res.text();
  } catch {
    return fallback;
  }
  // A static host may answer a missing file with its HTML page.
  if (text.trimStart().startsWith('<')) return fallback;
  const { config, errors } = checkSiteConfigText(text);
  if (config) return { config, errors };
  if (!logged) {
    logged = true;
    console.warn(
      `Configuration du site invalide, présentation par défaut.\n${errors.map(formatSiteError).join('\n')}`,
    );
  }
  return { config: DEFAULT_SITE, errors };
}
