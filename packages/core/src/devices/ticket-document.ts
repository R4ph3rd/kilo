import type { Micros } from '../money.js';
import type { Bps, Grams, MilliUnits } from '../quantity.js';

/** Frozen snapshot of a ticket for printing (invariant 3). No DOM types. */
export interface TicketDocumentLine {
  label: string;
  /** Exactly one of grams / milliUnits is set. */
  grams?: Grams;
  milliUnits?: MilliUnits;
  unitPrice: Micros;
  total: Micros;
  vatBps: Bps;
}

export interface TicketDocumentVat {
  vatBps: Bps;
  base: Micros;
  vat: Micros;
  /** Base plus VAT for this rate. */
  ttc?: Micros;
}

export interface TicketDocumentPayment {
  method: string;
  amount: Micros;
}

export interface TicketDocumentHeader {
  name: string;
  addressLines: string[];
  siret?: string;
  /** VAT number of the store (legal mention). */
  vatNumber?: string;
}

export interface TicketDocument {
  ticketNumber: string;
  /** UTC ISO 8601. */
  issuedAt: string;
  header: TicketDocumentHeader;
  lines: TicketDocumentLine[];
  vat: TicketDocumentVat[];
  totalExclVat: Micros;
  totalInclVat: Micros;
  payments: TicketDocumentPayment[];
  changeGiven: Micros;
  /** Free legal or courtesy mention printed at the bottom. */
  footer?: string;
}
