/** Where the design system (Storybook) lives for the current runtime, or null when it is not reachable. */
export function storybookUrl(): string | null {
  const w = window as unknown as Record<string, unknown>;
  const native = Boolean(w['__TAURI_INTERNALS__'] || w['Capacitor']);
  if (!native) return '/storybook/';
  const hosted = import.meta.env.VITE_STORYBOOK_URL as string | undefined;
  return hosted ? hosted : null;
}
