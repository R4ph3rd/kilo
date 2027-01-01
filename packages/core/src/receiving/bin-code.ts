// Bin QR content, the single definition for printing and scanning.

/** Prefix printed on bin labels. */
export const BIN_QR_PREFIX = 'kilo:bin:';

/** Prefix receiving recognised first: still accepted so that existing labels keep scanning. */
export const LEGACY_BIN_QR_PREFIX = 'KILO-BIN:';

const BIN_CODE = /^[A-Za-z0-9_-]{1,64}$/;

export function isBinCode(code: string): boolean {
  return BIN_CODE.test(code);
}

export function binQrContent(code: string): string {
  return `${BIN_QR_PREFIX}${code}`;
}

/**
 * The text after a bin prefix (to be checked with `isBinCode`), or null when `content` is not
 * a bin QR.
 */
export function stripBinQrPrefix(content: string): string | null {
  for (const prefix of [BIN_QR_PREFIX, LEGACY_BIN_QR_PREFIX]) {
    if (content.startsWith(prefix)) return content.slice(prefix.length);
  }
  return null;
}
