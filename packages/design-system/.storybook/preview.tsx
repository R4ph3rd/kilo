import { useEffect } from 'react';
import type { Preview } from '@storybook/react';
import '../src/index.css';
import './preview.css';

const preview: Preview = {
  parameters: {
    actions: { argTypesRegex: '^on[A-Z].*' },
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    backgrounds: { disable: true },
    layout: 'padded',
    options: {
      storySort: {
        order: [
          'Introduction',
          'Foundations',
          'Layout',
          'Actions',
          'Forms',
          'Feedback',
          'Navigation',
          'Checkout',
          'Receiving',
          'Stock and traceability',
          'Pricing and labels',
        ],
      },
    },
  },
  globalTypes: {
    theme: {
      description: 'Colour theme',
      defaultValue: 'light',
      toolbar: {
        title: 'Theme',
        icon: 'circlehollow',
        items: [
          { value: 'light', title: 'Light', icon: 'sun' },
          { value: 'dark', title: 'Dark', icon: 'moon' },
        ],
        dynamicTitle: true,
      },
    },
  },
  decorators: [
    (Story, context) => {
      const theme = (context.globals.theme as string) ?? 'light';
      useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
      }, [theme]);
      return (
        <div data-theme={theme} style={{ background: 'var(--bg)', color: 'var(--ink)' }}>
          <Story />
        </div>
      );
    },
  ],
};

export default preview;
