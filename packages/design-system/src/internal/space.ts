import type { CSSProperties } from 'react';
import type { SizeToken } from '../tokens/tokens';

/** Steps of the spacing scale (--space-N). */
export type SpaceStep = 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12 | 16;

export const space = (n: SpaceStep): string => `var(--space-${n})`;

/** CSS custom properties are not in CSSProperties; this is the one typed escape hatch. */
export const vars = (v: Record<string, string | undefined>): CSSProperties => {
  const out: Record<string, string> = {};
  for (const k of Object.keys(v)) {
    const val = v[k];
    if (val !== undefined) out[k] = val;
  }
  return out as CSSProperties;
};

export type SizeStep = SizeToken;
