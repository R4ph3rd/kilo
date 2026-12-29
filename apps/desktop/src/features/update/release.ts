/**
 * Latest GitHub release of Kilo, read without a token. Every failure (offline, 403 rate limit,
 * unexpected answer, missing asset or hash) gives null: the caller shows nothing.
 */
export const LATEST_RELEASE_URL = 'https://api.github.com/repos/R4ph3rd/kilo/releases/latest';
export const DOWNLOAD_PREFIX = 'https://github.com/R4ph3rd/kilo/releases/download/';
export const SUMS_ASSET = 'SHA256SUMS';
const TIMEOUT_MS = 15_000;

export const installerName = (version: string): string => `Kilo-Installer-${version}-windows.exe`;

export interface Update {
  version: string;
  url: string;
  sha256: string;
}

/** `v1.2.3` or `1.2.3`; null for anything else, pre-releases included. */
export function parseVersion(raw: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:\+[0-9A-Za-z.-]+)?$/.exec(raw.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** True when `candidate` is a final version strictly above `current`. */
export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate);
  // The running version may carry a pre-release suffix: compare its numbers.
  const b = parseVersion(current.split('-')[0] ?? '');
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return false;
}

/** The hash of `name` in a `sha256sum` listing (`<hex>  <name>` or `<hex> *<name>`). */
export function parseSha256Sums(text: string, name: string): string | null {
  for (const line of text.split('\n')) {
    const m = /^([0-9a-fA-F]{64})[ \t]+\*?(.+?)\r?$/.exec(line);
    if (m && m[2] === name) return m[1]!.toLowerCase();
  }
  return null;
}

interface Asset {
  name?: unknown;
  browser_download_url?: unknown;
  digest?: unknown;
}

const assetUrl = (a: Asset | undefined): string | null =>
  typeof a?.browser_download_url === 'string' && a.browser_download_url.startsWith(DOWNLOAD_PREFIX)
    ? a.browser_download_url
    : null;

async function get(url: string, accept: string): Promise<Response | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { Accept: accept }, signal: abort.signal });
    return res.ok ? res : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The hash of the installer: from `SHA256SUMS`. GitHub serves release files without CORS
 * headers, so when the web view cannot read that file, the digest GitHub publishes for the
 * installer in the API answer is used instead. Both present and different: refused.
 */
async function installerHash(
  sumsUrl: string,
  name: string,
  digest: unknown,
): Promise<string | null> {
  const fromApi =
    typeof digest === 'string'
      ? (/^sha256:([0-9a-f]{64})$/i.exec(digest)?.[1]?.toLowerCase() ?? null)
      : null;
  const res = await get(sumsUrl, 'text/plain');
  const text = res ? await res.text().catch(() => null) : null;
  if (text === null) return fromApi;
  const listed = parseSha256Sums(text, name);
  return listed !== null && (fromApi === null || fromApi === listed) ? listed : null;
}

export type CheckResult =
  { status: 'available'; update: Update } | { status: 'current' } | { status: 'failed' };

export async function checkForUpdate(current: string): Promise<CheckResult> {
  const failed: CheckResult = { status: 'failed' };
  const res = await get(LATEST_RELEASE_URL, 'application/vnd.github+json');
  if (!res) return failed;
  const body = (await res.json().catch(() => null)) as {
    tag_name?: unknown;
    prerelease?: unknown;
    draft?: unknown;
    assets?: unknown;
  } | null;
  if (!body || typeof body.tag_name !== 'string') return failed;
  if (body.prerelease === true || body.draft === true) return { status: 'current' };
  if (!isNewer(body.tag_name, current)) return { status: 'current' };
  const version = body.tag_name.trim().replace(/^v/, '');
  const assets = Array.isArray(body.assets) ? (body.assets as Asset[]) : [];
  const name = installerName(version);
  const installer = assets.find((a) => a.name === name);
  const url = assetUrl(installer);
  const sumsUrl = assetUrl(assets.find((a) => a.name === SUMS_ASSET));
  if (!url || !sumsUrl) return failed;
  const sha256 = await installerHash(sumsUrl, name, installer?.digest);
  return sha256 ? { status: 'available', update: { version, url, sha256 } } : failed;
}
