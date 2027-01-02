import type { ReceiptDocument } from '../features/pos/receipt';
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

interface PrintInfo {
  /** A ticket waiting for the browser print dialog. */
  ticket: ReceiptDocument | null;
  /** Prints a ticket through the browser. */
  printTicket: (doc: ReceiptDocument) => void;
  /** Called by the ticket print view once the dialog has been requested. */
  ticketPrinted: () => void;
}

const PrintContext = createContext<PrintInfo>({
  ticket: null,
  printTicket: () => {},
  ticketPrinted: () => {},
});

export function PrintProvider({ children }: { children: ReactNode }) {
  const [ticket, setTicket] = useState<ReceiptDocument | null>(null);
  const printTicket = useCallback((doc: ReceiptDocument) => setTicket(doc), []);
  const ticketPrinted = useCallback(() => setTicket(null), []);
  const value = useMemo(
    () => ({ ticket, printTicket, ticketPrinted }),
    [ticket, printTicket, ticketPrinted],
  );
  return <PrintContext.Provider value={value}>{children}</PrintContext.Provider>;
}

export function usePrint(): PrintInfo {
  return useContext(PrintContext);
}

/**
 * The paper: `children` are alone on the page for as long as this is mounted. Everything else stays
 * mounted and only gets `hidden`, so a screen keeps its state across a print. The effect runs
 * before any passive effect of the same render, so a `window.print()` made there sees the paper.
 */
export function PrintView({ children }: { children: ReactNode }) {
  const [host] = useState(() => document.createElement('div'));
  useLayoutEffect(() => {
    const hidden = Array.from(document.body.children).filter((el) => !el.hasAttribute('hidden'));
    for (const el of hidden) el.setAttribute('hidden', '');
    document.body.appendChild(host);
    return () => {
      host.remove();
      for (const el of hidden) el.removeAttribute('hidden');
    };
  }, [host]);
  return createPortal(children, host);
}
