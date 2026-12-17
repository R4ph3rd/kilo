import { fr, type FrKey } from './fr';

export type { FrKey };

/** Looks up a French string and fills `{name}` placeholders. */
export function t(key: FrKey, vars?: Record<string, string | number>): string {
  const text: string = fr[key];
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}

/** French plural of a counted noun: 0 and 1 are singular (rule R-N2). */
export function tCount(base: 'count.products' | 'cart.items', count: number): string {
  const form = count > 1 ? 'other' : count === 1 ? 'one' : 'zero';
  return t(`${base}.${form}` as FrKey, { count });
}
