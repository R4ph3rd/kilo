import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkForUpdate,
  DOWNLOAD_PREFIX,
  isNewer,
  LATEST_RELEASE_URL,
  parseSha256Sums,
  parseVersion,
} from './release';
import { checkDue, DAY_MS, RETRY_MS } from './schedule';
import { fakeGitHub, HASH, release } from './testRelease';

afterEach(() => vi.unstubAllGlobals());

describe('versions', () => {
  it('compares numbers, not strings', () => {
    expect(isNewer('v0.10.0', '0.9.9')).toBe(true);
    expect(isNewer('1.0.0', '0.99.99')).toBe(true);
    expect(isNewer('0.1.1', '0.1.1')).toBe(false);
    expect(isNewer('0.1.0', '0.1.1')).toBe(false);
    expect(isNewer('0.2.0', '0.1.0-dev')).toBe(true);
  });
  it('ignores pre-releases and anything else', () => {
    expect(parseVersion('v1.2.3-rc.1')).toBeNull();
    expect(isNewer('2.0.0-beta', '0.0.1')).toBe(false);
    expect(isNewer('nightly', '0.0.1')).toBe(false);
  });
});

describe('SHA256SUMS', () => {
  it('finds the exact file, in text or binary form', () => {
    const text = `${'b'.repeat(64)}  other.zip\r\n${HASH.toUpperCase()} *a.exe\r\n`;
    expect(parseSha256Sums(text, 'a.exe')).toBe(HASH);
    expect(parseSha256Sums(text, 'other.zip')).toBe('b'.repeat(64));
  });
  it('refuses a missing file or a short hash', () => {
    expect(parseSha256Sums(`${HASH}  a.exe.sig`, 'a.exe')).toBeNull();
    expect(parseSha256Sums('abc  a.exe', 'a.exe')).toBeNull();
  });
});

describe('checkForUpdate', () => {
  const run = (...args: Parameters<typeof fakeGitHub>) => {
    const fn = fakeGitHub(...args);
    return checkForUpdate('0.1.0').then((r) => ({ r, fn }));
  };

  it('returns the Windows installer and its listed hash, without a token', async () => {
    const { r, fn } = await run(release('9.0.0'));
    expect(r).toEqual({
      status: 'available',
      update: {
        version: '9.0.0',
        url: `${DOWNLOAD_PREFIX}v9.0.0/Kilo-Installer-9.0.0-windows.exe`,
        sha256: HASH,
      },
    });
    expect(fn.mock.calls[0]![0]).toBe(LATEST_RELEASE_URL);
    expect(JSON.stringify(fn.mock.calls)).not.toMatch(/authorization/i);
  });
  it('is current for the same version or a pre-release', async () => {
    expect((await run(release('0.1.0'))).r.status).toBe('current');
    expect((await run({ ...release('9.0.0'), prerelease: true })).r.status).toBe('current');
  });
  it('stays quiet offline or rate limited', async () => {
    expect((await run(new Error('offline'))).r.status).toBe('failed');
    expect((await run(403)).r.status).toBe('failed');
  });
  it('refuses a release without SHA256SUMS, without the installer line or off the repo', async () => {
    const full = release('9.0.0');
    const noSums = { ...full, assets: full.assets.slice(0, 1) };
    expect((await run(noSums)).r.status).toBe('failed');
    expect((await run(full, `${HASH}  other.exe`)).r.status).toBe('failed');
    const elsewhere = {
      ...full,
      assets: [
        { ...full.assets[0]!, browser_download_url: 'https://x.test/k.exe' },
        full.assets[1],
      ],
    };
    expect((await run(elsewhere as typeof full)).r.status).toBe('failed');
  });
  it('uses the API digest only when the sums file cannot be read', async () => {
    const withDigest = release('9.0.0', `sha256:${HASH}`);
    expect((await run(withDigest, new Error('CORS'))).r.status).toBe('available');
    expect((await run(release('9.0.0'), new Error('CORS'))).r.status).toBe('failed');
    expect((await run(release('9.0.0', `sha256:${'c'.repeat(64)}`))).r.status).toBe('failed');
  });
});

describe('schedule', () => {
  it('runs once a day, sooner after a failure', () => {
    expect(checkDue({}, 0)).toBe(true);
    expect(checkDue({ checkedAt: 0 }, DAY_MS - 1)).toBe(false);
    expect(checkDue({ checkedAt: 0 }, DAY_MS)).toBe(true);
    expect(checkDue({ checkedAt: 0, failed: true }, RETRY_MS)).toBe(true);
  });
});
