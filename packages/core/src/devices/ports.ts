import type { Grams } from '../quantity.js';
import type { TicketDocument } from './ticket-document.js';

export interface ScaleReading {
  /** Passed through unchanged from the device (invariant 4). */
  grams: Grams;
  stable: boolean;
  /** UTC ISO 8601. */
  at: string;
}

export interface ScaleReader {
  readonly status: 'connected' | 'disconnected';
  subscribe(listener: (r: ScaleReading) => void): () => void;
}

export interface TicketPrinter {
  print(doc: TicketDocument): Promise<'printed' | 'unavailable'>;
}

export type DrawerOpenReason = 'sale' | 'cash-in' | 'cash-out' | 'manual' | (string & {});

export interface CashDrawer {
  open(reason: DrawerOpenReason): Promise<'opened' | 'unavailable'>;
}
