import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface SyncInfo {
  state: 'synced' | 'syncing' | 'offline';
  pending: number;
}

const SyncContext = createContext<SyncInfo>({ state: 'synced', pending: 0 });

/** Online state from the browser; the pending count is a placeholder until the sync module lands. */
export function SyncProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  const value = useMemo<SyncInfo>(
    () => ({ state: online ? 'synced' : 'offline', pending: 0 }),
    [online],
  );
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncInfo {
  return useContext(SyncContext);
}
