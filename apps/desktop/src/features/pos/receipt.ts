import type { SettingValue, TicketDocument, TicketDocumentVat, Micros } from '@kilo/core';

/** Setting keys of the store's legal mentions (synced through `settings.changed`). */
export const STORE_KEYS = {
  name: 'store.name',
  address: 'store.address',
  siret: 'store.siret',
  vatNumber: 'store.vatNumber',
  footer: 'store.receiptFooter',
} as const;

export interface StoreProfile {
  name: string;
  /** One line per row, as typed. */
  address: string;
  siret: string;
  vatNumber: string;
  footer: string;
}

export type MentionKey = 'name' | 'address' | 'siret' | 'vatNumber';
/** The mentions the law expects on a receipt. The footer is free and never required. */
export const REQUIRED_MENTIONS: readonly MentionKey[] = ['name', 'address', 'siret', 'vatNumber'];

const text = (v: SettingValue | undefined): string => (typeof v === 'string' ? v.trim() : '');

export function storeProfile(settings: Record<string, SettingValue>): StoreProfile {
  return {
    name: text(settings[STORE_KEYS.name]),
    address: text(settings[STORE_KEYS.address]),
    siret: text(settings[STORE_KEYS.siret]),
    vatNumber: text(settings[STORE_KEYS.vatNumber]),
    footer: text(settings[STORE_KEYS.footer]),
  };
}

export function missingMentions(p: StoreProfile): MentionKey[] {
  return REQUIRED_MENTIONS.filter((k) => p[k] === '');
}

/** A VAT row of the receipt: the base, VAT and TTC of the sale as computed by core. */
export interface ReceiptVat extends TicketDocumentVat {
  ttc: Micros;
}

/** The ticket document plus the mentions the shared core type does not carry yet. */
export interface ReceiptDocument extends TicketDocument {
  header: TicketDocument['header'] & { vatNumber?: string };
  vat: ReceiptVat[];
  footer?: string;
}
