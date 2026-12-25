import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

const hexColour = '^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$';
const hexInString = '#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b';
const pxInString = '\\b\\d+(\\.\\d+)?px\\b';
const pxInTemplate = '(^px\\b|\\d(\\.\\d+)?px\\b)';
const colourFn = '\\b(rgba?|hsla?)\\(';

const dsRules = [
  {
    selector: `Literal[value=/${hexColour}/], Literal[value=/(^|[\\s:(,])${hexInString}/]`,
    message: 'Hardcoded hex colour. Use a design token from @kilo/design-system.',
  },
  {
    selector: `Literal[value=/${pxInString}/]`,
    message: 'Hardcoded px value. Use a design token from @kilo/design-system.',
  },
  {
    selector: `Literal[value=/${colourFn}/i], TemplateElement[value.raw=/${colourFn}/i]`,
    message: 'Hardcoded rgb()/hsl() colour. Use a design token from @kilo/design-system.',
  },
  {
    selector: `TemplateElement[value.raw=/${pxInTemplate}/]`,
    message:
      'Hardcoded px value in a template literal. Use a design token from @kilo/design-system.',
  },
  {
    selector: 'JSXAttribute[name.name="style"]',
    message: 'Inline style attribute. Use design-system components and tokens.',
  },
  {
    selector: 'JSXOpeningElement[name.name=/^(button|input|select|textarea|table)$/]',
    message:
      'Raw form or table element. Use the design-system component (Button, Input, Select, Textarea, Table).',
  },
  {
    selector: 'JSXOpeningElement[name.name=/^(div|span|p|section|ul|li)$/]',
    message: 'Raw layout element. Use Stack, Inline, Grid, Panel or PageLayout (R-A6).',
  },
];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      // Packaged server output (apps/server/release/kilo-server-*/store holds the built storefront).
      'apps/server/release/**',
      '**/node_modules/**',
      '**/coverage/**',
      'docs/**',
      'analytics/**',
      '**/storybook-static/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/src-tauri/**',
      '.claude/**',
      '**/.claude/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    files: [
      'apps/desktop/src/**/*.{ts,tsx}',
      'apps/server-launcher/src/**/*.{ts,tsx}',
      'apps/store/src/**/*.{ts,tsx}',
    ],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...dsRules.map((r) => ({ selector: r.selector, message: r.message })),
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs', '**/scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        Buffer: 'readonly',
        console: 'readonly',
        URL: 'readonly',
      },
    },
  },
);
