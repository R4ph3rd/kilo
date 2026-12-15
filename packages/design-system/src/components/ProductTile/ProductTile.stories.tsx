import type { Meta, StoryObj } from '@storybook/react';
import { ProductTile } from './ProductTile';

const meta = {
  title: 'Checkout/ProductTile',
  component: ProductTile,
  tags: ['autodocs'],
} satisfies Meta<typeof ProductTile>;
export default meta;
type Story = StoryObj<typeof meta>;

export const BulkTop: Story = {
  args: { name: 'Lentilles vertes', price: 6_300_000, category: 'bulk', reason: 'top' },
};
export const LowStock: Story = {
  args: {
    name: 'Tomates cœur de bœuf',
    price: 3_950_000,
    category: 'produce',
    reason: 'expiring',
    stock: 'low',
  },
};
export const Selected: Story = {
  args: { name: 'Clémentines', price: 4_200_000, category: 'fruit', reason: 'new', selected: true },
};
export const Pinned: Story = {
  args: { name: 'Flocons d’avoine', price: 3_100_000, category: 'dry', pinned: true },
};
export const OutOfStock: Story = {
  args: { name: 'Courge butternut', price: 2_800_000, category: 'produce', stock: 'out' },
};
export const PerPiece: Story = {
  args: { name: 'Savon d’Alep', price: 4_900_000, unit: 'pièce', category: 'dry' },
};
export const DynamicWithReasonLabel: Story = {
  args: {
    name: 'Amandes entières',
    price: 12_400_000,
    category: 'dry',
    reason: 'top',
    reasonLabel: 'Top de la semaine',
  },
};
