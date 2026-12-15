import { useCallback, useEffect, useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';
export const THEME_KEY = 'kilo.theme';

/** In-memory fallback when storage is unavailable. */
let memory: Theme = 'light';
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    /* storage unavailable: use the in-memory choice */
  }
  return memory;
}

function write(t: Theme) {
  memory = t;
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {
    /* storage unavailable: keep the in-memory choice */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** One shared theme state for every consumer. */
export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void } {
  const theme = useSyncExternalStore(subscribe, read, () => 'light' as Theme);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);
  const setTheme = useCallback((t: Theme) => write(t), []);
  return { theme, setTheme };
}
