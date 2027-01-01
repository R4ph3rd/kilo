import type { Meta, StoryObj } from '@storybook/react';
import { KeyValueList } from './KeyValueList';
import { desk } from '../../storefront/screenStates';

const meta = {
  title: 'Pricing and labels/KeyValueList',
  component: KeyValueList,
  tags: ['autodocs'],
} satisfies Meta<typeof KeyValueList>;
export default meta;
type Story = StoryObj<typeof meta>;

const items = [
  { key: 'lot', label: 'Lot', value: 'L-2412-07' },
  { key: 'origin', label: 'Origine', value: 'Italie' },
  { key: 'dlc', label: 'DLC', value: '12/01/2027' },
  { key: 'qty', label: 'Quantité', value: '12,500 kg', emphasis: true },
];

export const Default: Story = { args: { items } };
export const Compact: Story = { args: { items, density: 'compact' } };

/** Summaries of the till settings, calculator and day closing. */
const about = {
  items: [
    { key: 'v', label: 'Version', value: '0.1.2' },
    { key: 'c', label: 'Canal', value: 'pilote' },
    { key: 'b', label: 'Compilation', value: '01/06/2026, commit 1a2b3c4' },
    { key: 'n', label: 'Notes de version', value: 'https://exemple.fr/notes' },
  ],
};
export const TillFourRows: Story = { parameters: desk(1094), args: about };
export const TillThreeRows: Story = {
  parameters: desk(1094),
  args: { items: about.items.slice(0, 3) },
};
export const TillTwoRows: Story = {
  parameters: desk(1094),
  args: { items: about.items.slice(0, 2) },
};

export const TillPairing: Story = {
  parameters: desk(1094),
  args: {
    density: 'compact',
    items: [
      { key: 'a', label: 'Adresse du serveur', value: 'https://exemple.fr' },
      { key: 'c', label: 'Code à usage unique', value: 'KXPR4827' },
    ],
  },
};
