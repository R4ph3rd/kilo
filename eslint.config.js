import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

const hexColour = '^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$';
const hexInString = '#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b';
const pxInString = '\\b\\d+(\\.\\d+)?px\\b';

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
    selector: 'JSXOpeningElement[name.name=/^(button|input|select)$/]',
    message: 'Raw form element. Use the design-system component (Button, Input, Select).',
  },
];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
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
    files: ['apps/desktop/src/**/*.{ts,tsx}'],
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
      globals: { process: 'readonly', Buffer: 'readonly', console: 'readonly' },
    },
  },
);
