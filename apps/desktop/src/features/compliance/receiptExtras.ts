import { renderSoftwareMention, STORE_SETTING_KEYS, type SettingValue } from '@kilo/core';
import type { Kilo } from '@kilo/db';
import type { PrintExtras } from '../../app/print';
import { t } from '../../i18n';

const text = (v: SettingValue | undefined): string => (typeof v === 'string' ? v.trim() : '');

/**
 * What a receipt prints beyond the sale snapshot: the signature fingerprint, the software
 * version, the legal mentions of the store (VAT, returns, software) and, for a reprint, the
 * duplicate number. Local reads only; a failure gives an empty result and the ticket still prints.
 */
export async function receiptExtras(
  kilo: Kilo,
  saleId: string,
  duplicate?: number,
): Promise<PrintExtras> {
  try {
    const [data, settings] = await Promise.all([kilo.receiptData(saleId), kilo.queries.settings()]);
    const k = STORE_SETTING_KEYS;
    const version = data?.softwareVersion ?? '';
    const software = text(settings[k.softwareMention]);
    const mentions = [
      text(settings[k.vatMention]),
      text(settings[k.returnsNotice]),
      software === '' ? '' : renderSoftwareMention(software, version),
    ].filter((m) => m !== '');
    return {
      fingerprint: data?.fingerprint ?? null,
      softwareVersion: version,
      mentions,
      ...(duplicate !== undefined ? { duplicate } : {}),
    };
  } catch {
    return { fingerprint: null, softwareVersion: '', mentions: [] };
  }
}

/** The lines printed under the sale: legal mentions, then signature fingerprint and version. */
export function extraLines(x: PrintExtras): string[] {
  const signature = x.fingerprint
    ? t('pos.print.signature', { fingerprint: x.fingerprint })
    : t('pos.print.unsigned');
  const version = x.softwareVersion
    ? ` · ${t('pos.print.version', { version: x.softwareVersion })}`
    : '';
  return [...x.mentions, `${signature}${version}`];
}
