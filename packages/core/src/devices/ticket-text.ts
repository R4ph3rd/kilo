import { divRound, type Micros } from '../money.js';
import type { TicketDocument } from './ticket-document.js';

const WIDTH = 42;

function eur(m: Micros): string {
  const cents = divRound(BigInt(m), 10_000n, 'halfEven');
  const neg = cents < 0n;
  const abs = neg ? -cents : cents;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${neg ? '-' : ''}${abs / 100n},${frac}`;
}

function row(left: string, right: string): string {
  const gap = WIDTH - left.length - right.length;
  return gap >= 1 ? left + ' '.repeat(gap) + right : `${left} ${right}`;
}

/** Number of characters in the fingerprint shown on the ticket. */
export const FINGERPRINT_DISPLAY_LENGTH = 8;

/**
 * Plain-text rendering of a ticket (pure, no I/O). Body layout is unchanged for documents
 * without the fiscal, duplicate and legalMentions fields.
 * Order: [DUPLICATA] header, lines, VAT, totals, payments, legal mentions, signature, footer.
 */
export function renderTicketText(doc: TicketDocument): string {
  const out: string[] = [];
  if (doc.duplicate) out.push(`*** DUPLICATA n° ${doc.duplicate.copyNumber} ***`, '');
  out.push(doc.header.name, ...doc.header.addressLines);
  if (doc.header.siret) out.push(`SIRET ${doc.header.siret}`);
  if (doc.header.vatNumber) out.push(`TVA ${doc.header.vatNumber}`);
  out.push(row(`Ticket ${doc.ticketNumber}`, doc.issuedAt));
  for (const l of doc.lines) {
    const qty = l.grams !== undefined ? `${l.grams} g` : `${l.milliUnits ?? 0} mu`;
    out.push(row(`${l.label} ${qty}`, eur(l.total)));
  }
  for (const v of doc.vat) out.push(row(`TVA ${v.vatBps} bps base ${eur(v.base)}`, eur(v.vat)));
  out.push(row('Total HT', eur(doc.totalExclVat)), row('Total TTC', eur(doc.totalInclVat)));
  for (const p of doc.payments) out.push(row(p.method, eur(p.amount)));
  out.push(row('Rendu', eur(doc.changeGiven)));
  if (doc.legalMentions) out.push(...doc.legalMentions);
  if (doc.fiscal) {
    const fp = doc.fiscal.fingerprint
      ? doc.fiscal.fingerprint.slice(0, FINGERPRINT_DISPLAY_LENGTH).toUpperCase()
      : '--------';
    out.push(`Signature : ${fp} · Kilo version ${doc.fiscal.softwareVersion}`);
  }
  if (doc.footer) out.push(doc.footer);
  return out.join('\n');
}
