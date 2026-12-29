/** Test fixtures of the update check: a GitHub release and a fetch that serves it. */
import { vi } from 'vitest';
import { DOWNLOAD_PREFIX, installerName, LATEST_RELEASE_URL, SUMS_ASSET } from './release';

export const HASH = 'a'.repeat(64);

export function release(version: string, digest?: string) {
  const asset = (name: string, extra = {}) => ({
    name,
    browser_download_url: `${DOWNLOAD_PREFIX}v${version}/${name}`,
    ...extra,
  });
  return {
    tag_name: `v${version}`,
    prerelease: false,
    assets: [asset(installerName(version), digest ? { digest } : {}), asset(SUMS_ASSET)],
  };
}

/** `latest`: the release, an HTTP status or a network error; `sums`: the listing or an error. */
export function fakeGitHub(
  latest: ReturnType<typeof release> | number | Error,
  sums?: string | Error,
) {
  const fn = vi.fn(async (...[url]: [string, RequestInit?]) => {
    if (url === LATEST_RELEASE_URL) {
      if (latest instanceof Error) throw latest;
      if (typeof latest === 'number') return new Response('{}', { status: latest });
      return new Response(JSON.stringify(latest));
    }
    if (sums instanceof Error) throw sums;
    const version = /download\/v([^/]+)\//.exec(url)?.[1] ?? '';
    return new Response(sums ?? `${HASH}  ${installerName(version)}\n`);
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}
