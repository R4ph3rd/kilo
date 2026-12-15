import { fr, type MessageKey } from './fr';

const dict: Record<string, string> = fr;

/** Translate a key; `{name}` placeholders are filled from params. Missing keys return the key. */
export function t(
  key: MessageKey | (string & {}),
  params?: Record<string, string | number>,
): string {
  const msg = dict[key];
  if (msg === undefined) return key;
  if (!params) return msg;
  return msg.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in params ? String(params[name]) : m,
  );
}

export function useT() {
  return t;
}
