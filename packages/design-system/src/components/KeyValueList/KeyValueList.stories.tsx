import type { Meta, StoryObj } from '@storybook/react';
import { KeyValueList } from './KeyValueList';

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
