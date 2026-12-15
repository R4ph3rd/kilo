import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

interface PrintInfo {
  /** True while a screen renders its print view: the shell then drops navigation and header. */
  printing: boolean;
  setPrinting: (on: boolean) => void;
}

const PrintContext = createContext<PrintInfo>({ printing: false, setPrinting: () => {} });

export function PrintProvider({ children }: { children: ReactNode }) {
  const [printing, setPrinting] = useState(false);
  const value = useMemo(() => ({ printing, setPrinting }), [printing]);
  return <PrintContext.Provider value={value}>{children}</PrintContext.Provider>;
}

export function usePrint(): PrintInfo {
  return useContext(PrintContext);
}
