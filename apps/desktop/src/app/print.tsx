import type { ReceiptDocument } from '../features/pos/receipt';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

/** Extra receipt lines that are not part of the sale snapshot (K-PLT-040). */
export interface PrintExtras {
  /** Short fingerprint of the ticket signature; null for an unsigned ticket. */
  fingerprint: string | null;
  softwareVersion: string;
  /** Legal mentions already rendered (VAT, returns notice, software). */
  mentions: string[];
  /** Duplicate number k of a reprint: the receipt prints « DUPLICATA n° k ». */
  duplicate?: number;
}

interface PrintInfo {
  /** True while a screen renders its print view: the shell then drops navigation and header. */
  printing: boolean;
  setPrinting: (on: boolean) => void;
  /** A ticket waiting for the browser print dialog (the shell shows only this document). */
  ticket: ReceiptDocument | null;
  /** Fingerprint, version, mentions and duplicate number of the waiting ticket. */
  extras: PrintExtras | null;
  /** Prints a ticket through the browser. `notice` is shown once the till is back. */
  printTicket: (doc: ReceiptDocument, notice?: string, extras?: PrintExtras) => void;
  /** Called by the ticket print view once the dialog has been requested. */
  ticketPrinted: () => void;
  /** A message kept across the print view, read once by the screen that comes back. */
  takeNotice: () => string | null;
}

const PrintContext = createContext<PrintInfo>({
  printing: false,
  setPrinting: () => {},
  ticket: null,
  extras: null,
  printTicket: () => {},
  ticketPrinted: () => {},
  takeNotice: () => null,
});

export function PrintProvider({ children }: { children: ReactNode }) {
  const [printing, setPrinting] = useState(false);
  const [ticket, setTicket] = useState<ReceiptDocument | null>(null);
  const [extras, setExtras] = useState<PrintExtras | null>(null);
  const notice = useRef<string | null>(null);
  const printTicket = useCallback((doc: ReceiptDocument, message?: string, more?: PrintExtras) => {
    notice.current = message ?? null;
    setExtras(more ?? null);
    setTicket(doc);
  }, []);
  const ticketPrinted = useCallback(() => setTicket(null), []);
  const takeNotice = useCallback(() => {
    const n = notice.current;
    notice.current = null;
    return n;
  }, []);
  const value = useMemo(
    () => ({ printing, setPrinting, ticket, extras, printTicket, ticketPrinted, takeNotice }),
    [printing, ticket, extras, printTicket, ticketPrinted, takeNotice],
  );
  return <PrintContext.Provider value={value}>{children}</PrintContext.Provider>;
}

export function usePrint(): PrintInfo {
  return useContext(PrintContext);
}
