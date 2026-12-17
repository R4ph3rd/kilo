// Generates src/tokens/tokens.ts from src/tokens/tokens.json. Run: node scripts/gen-tokens.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';

const here = dirname(fileURLToPath(import.meta.url));

const t = JSON.parse(readFileSync(resolve(here, '../src/tokens/tokens.json'), 'utf8'));
const names = (arr) => arr.map((x) => x.name);
const list = (n, arr) =>
  `export const ${n} = [\n${names(arr)
    .map((x) => `  '${x}',`)
    .join('\n')}\n] as const;\n`;
const union = (n, c) => `export type ${n} = (typeof ${c})[number];\n`;
const styles = t.type.groups.flatMap((g) => g.styles);

const out = `// Generated from tokens.json by scripts/gen-tokens.mjs. Do not edit by hand.
// Each name maps to the CSS custom property --<name> (type styles: --text-<name>).

${list('colorTokens', t.color.tokens)}${union('ColorToken', 'colorTokens')}
${list('spacingTokens', t.spacing.tokens)}${union('SpacingToken', 'spacingTokens')}
${list('radiusTokens', t.radius.tokens)}${union('RadiusToken', 'radiusTokens')}
${list('shadowTokens', t.shadow.tokens)}${union('ShadowToken', 'shadowTokens')}
${list('sizeTokens', t.size.tokens)}${union('SizeToken', 'sizeTokens')}
${list('breakpointTokens', t.breakpoint.tokens)}${union('BreakpointToken', 'breakpointTokens')}
${list('typeStyles', styles)}${union('TypeStyle', 'typeStyles')}
export type Theme = 'light' | 'dark';

/** CSS custom property reference for a token name, e.g. cssVar('space-3') -> 'var(--space-3)'. */
export const cssVar = (
  name: ColorToken | SpacingToken | RadiusToken | ShadowToken | SizeToken,
): string => \`var(--\${name})\`;
`;
// Format with the repo prettier config so the committed file passes `prettier --check`.
const target = resolve(here, '../src/tokens/tokens.ts');
const config = (await resolveConfig(target)) ?? {};
writeFileSync(target, await format(out, { ...config, filepath: target }));
