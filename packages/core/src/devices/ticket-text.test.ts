import { describe, expect, it } from 'vitest';
import { micros } from '../money.js';
import type { Bps, Grams } from '../quantity.js';
import { renderTicketText } from './ticket-text.js';
import type { TicketDocument } from './ticket-document.js';

const base: TicketDocument = {
  ticketNumber: 'T-1',
  issuedAt: '2026-01-02T10:00:00.000Z',
  header: { name: 'Vrac', addressLines: ['1 rue X'] },
  lines: [
    {
      label: 'Riz',
      grams: 500 as Grams,
      unitPrice: micros(4_000_000),
      total: micros(2_000_000),
      vatBps: 550 as Bps,
    },
  ],
  vat: [{ vatBps: 550 as Bps, base: micros(1_895_735), vat: micros(104_265) }],
  totalExclVat: micros(1_895_735),
  totalInclVat: micros(2_000_000),
  payments: [{ method: 'cash', amount: micros(2_000_000) }],
  changeGiven: micros(0),
  footer: 'Merci',
};

describe('renderTicketText', () => {
  it('old documents render without fiscal sections', () => {
    const t = renderTicketText(base);
    expect(t).not.toContain('Signature');
    expect(t).not.toContain('DUPLICATA');
    expect(t.endsWith('Merci')).toBe(true);
    expect(t).toContain('Total TTC');
  });

  it('prints legal mentions then signature after the totals, before footer', () => {
    const t = renderTicketText({
      ...base,
      legalMentions: ['TVA acquittée', 'Garantie légale'],
      fiscal: { fingerprint: 'abcdef0123456789', softwareVersion: '1.2.3' },
    });
    const i = (s: string) => t.indexOf(s);
    expect(i('Rendu')).toBeLessThan(i('TVA acquittée'));
    expect(i('Garantie légale')).toBeLessThan(i('Signature : ABCDEF01 · Kilo version 1.2.3'));
    expect(i('Signature')).toBeLessThan(i('Merci'));
  });

  it('prints a placeholder when unsigned', () => {
    const t = renderTicketText({
      ...base,
      fiscal: { fingerprint: null, softwareVersion: '1.0.0' },
    });
    expect(t).toContain('Signature : -------- · Kilo version 1.0.0');
  });

  it('prints DUPLICATA at the top', () => {
    const t = renderTicketText({ ...base, duplicate: { copyNumber: 2 } });
    expect(t.split('\n')[0]).toBe('*** DUPLICATA n° 2 ***');
  });
});
