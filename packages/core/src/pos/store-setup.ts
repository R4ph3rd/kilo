// Store identity settings and default legal mentions. Pure: no I/O.
import type { SettingValue } from './settings.js';

/** Setting keys of the store profile (synced through `settings.changed`). */
export const STORE_SETTING_KEYS = {
  name: 'store.name',
  address: 'store.address',
  siret: 'store.siret',
  vatNumber: 'store.vatNumber',
  footer: 'store.receiptFooter',
  vatMention: 'store.vatMention',
  returnsNotice: 'store.returnsNotice',
  softwareMention: 'store.softwareMention',
} as const;

export type StoreSetupItem = 'storeName' | 'address' | 'siret' | 'vatNumber' | 'legalMentions';

export interface StoreSetup {
  /** True when the store name is set. Other missing items are advisory. */
  complete: boolean;
  missing: StoreSetupItem[];
}

export interface LegalMentions {
  receiptFooter: string;
  vatMention: string;
  returnsNotice: string;
  /** Contains the `{version}` placeholder. */
  softwareMention: string;
}

const text = (v: SettingValue | undefined): string => (typeof v === 'string' ? v.trim() : '');

/** French defaults the UI pre-fills. All are editable and saved as settings events. */
export function defaultLegalMentions(): LegalMentions {
  return {
    receiptFooter: 'Merci de votre visite',
    vatMention: 'Prix TTC, TVA incluse',
    returnsNotice: 'Les produits alimentaires ne sont ni repris ni échangés.',
    softwareMention: 'Logiciel de caisse Kilo, version {version}',
  };
}

/** Fills the `{version}` placeholder of a software mention. */
export const renderSoftwareMention = (mention: string, version: string): string =>
  mention.split('{version}').join(version);

/** Only a missing store name blocks (`complete` false). */
export function storeSetup(settings: Record<string, SettingValue>): StoreSetup {
  const k = STORE_SETTING_KEYS;
  const missing: StoreSetupItem[] = [];
  if (text(settings[k.name]) === '') missing.push('storeName');
  if (text(settings[k.address]) === '') missing.push('address');
  if (text(settings[k.siret]) === '') missing.push('siret');
  if (text(settings[k.vatNumber]) === '') missing.push('vatNumber');
  if (
    [k.footer, k.vatMention, k.returnsNotice, k.softwareMention].every(
      (key) => text(settings[key]) === '',
    )
  )
    missing.push('legalMentions');
  return { complete: !missing.includes('storeName'), missing };
}
