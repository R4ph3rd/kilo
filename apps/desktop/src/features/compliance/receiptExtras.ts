import {
  FINGERPRINT_DISPLAY_LENGTH,
  renderSoftwareMention,
  STORE_SETTING_KEYS,
  type SettingValue,
  type TicketDocument,
} from '@kilo/core';
import type { Kilo } from '@kilo/db';
import { t } from '../../i18n';

const text = (v: SettingValue | undefined): string => (typeof v === 'string' ? v.trim() : '');

/**
 * FISCAL: completes the frozen ticket document with what a receipt prints beyond the sale
 * snapshot: `fiscal` (signature fingerprint, software version), `legalMentions` (VAT, returns,
 * software) and, for a reprint, `duplicate`. The same document feeds the hardware printer port
 * and the on-screen print view. Local reads only; a failure leaves an unsigned document without
 * mentions and the ticket still prints.
 *
 * Duplicate: the mentions are the ones in force now. The db package exposes no settings history
 * by event date, so the mentions of the sale date cannot be read from the UI layer.
 */
export async function withReceiptExtras(
  kilo: Kilo,
  doc: TicketDocument,
  saleId: string,
  duplicate?: number,
): Promise<TicketDocument> {
  const dup = duplicate !== undefined ? { duplicate: { copyNumber: duplicate } } : {};
  try {
    const [data, settings] = await Promise.all([kilo.receiptData(saleId), kilo.queries.settings()]);
    const k = STORE_SETTING_KEYS;
    const version = data?.softwareVersion ?? '';
    const software = text(settings[k.softwareMention]);
    const legalMentions = [
      text(settings[k.vatMention]),
      text(settings[k.returnsNotice]),
      software === '' ? '' : renderSoftwareMention(software, version),
    ].filter((m) => m !== '');
    return {
      ...doc,
      fiscal: { fingerprint: data?.fingerprint ?? null, softwareVersion: version },
      ...(legalMentions.length > 0 ? { legalMentions } : {}),
      ...dup,
    };
  } catch {
    return { ...doc, fiscal: { fingerprint: null, softwareVersion: '' }, ...dup };
  }
}

/** The signature line of a document: short fingerprint (or « non signé »), then the version. */
export function signatureLine(fiscal: NonNullable<TicketDocument['fiscal']>): string {
  const signature = fiscal.fingerprint
    ? t('pos.print.signature', {
        fingerprint: fiscal.fingerprint.slice(0, FINGERPRINT_DISPLAY_LENGTH).toUpperCase(),
      })
    : t('pos.print.unsigned');
  const version = fiscal.softwareVersion
    ? ` · ${t('pos.print.version', { version: fiscal.softwareVersion })}`
    : '';
  return `${signature}${version}`;
}
