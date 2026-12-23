import type { Meta, StoryObj } from '@storybook/react';
import { Tabs } from './Tabs';

const meta = {
  title: 'Navigation/Tabs',
  component: Tabs,
  tags: ['autodocs'],
} satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

const tabs = [
  {
    value: 'dyn',
    label: 'Zone dynamique',
    icon: 'sparkles' as const,
    content: <p>Tuiles dynamiques</p>,
  },
  {
    value: 'pin',
    label: 'Épinglés',
    count: 12,
    icon: 'pin' as const,
    content: <p>Tuiles épinglées</p>,
  },
  {
    value: 'cat',
    label: 'Catalogue',
    count: 240,
    icon: 'search' as const,
    content: <p>Catalogue complet</p>,
  },
];

/** Till centre: three tabs replace three stacked sections (R-F4). */
export const Till: Story = { args: { label: 'Produits', tabs } };
export const KeepMounted: Story = {
  args: {
    label: 'Produits',
    keepMounted: true,
    tabs: tabs.map((t) => ({ ...t, content: <input aria-label={`Recherche ${t.label}`} /> })),
  },
};
export const WithDisabledTab: Story = {
  args: { label: 'Produits', tabs: tabs.map((t, i) => ({ ...t, disabled: i === 1 })) },
};
