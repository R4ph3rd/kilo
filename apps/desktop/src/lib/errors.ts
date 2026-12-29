import { KiloError } from '@kilo/db';
import { t } from '../i18n';

/** An error whose message is already a translated sentence, safe to show as is. */
export class UiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UiError';
  }
}

/**
 * French sentence for any failure. Raw codes and English exception texts never reach the screen:
 * KiloError codes map to `error.<code>`, everything else to a generic message.
 */
export function errorMessage(e: unknown): string {
  if (e instanceof UiError) return e.message;
  if (e instanceof KiloError) {
    if (e.code === 'code_taken' && e.data?.ownerProductName)
      return t('error.code_taken.named', { name: e.data.ownerProductName });
    // Core rule detail (ticket and refund rules) has a more precise sentence when one exists.
    if (e.detail) {
      const key = `pos.err.${e.code}.${e.detail}`;
      const precise = t(key);
      if (precise !== key) return precise;
    }
    return t(`error.${e.code}`);
  }
  return t('error.unknown');
}

/** Decoder error codes (core) to French. Unknown codes fall back to a generic reason. */
export function scanErrorMessage(code: string): string {
  const ai = /^(bad_length_ai|duplicate_ai|bad_date_ai)_(\w+)$/.exec(code);
  if (ai) return t(`scan.err.${ai[1]}`, { ai: ai[2]! });
  const key = `scan.err.${code}`;
  const msg = t(key);
  return msg === key ? t('scan.err.other') : msg;
}
