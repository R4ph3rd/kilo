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
  args: { name: 'Lentilles vertes', price: 6.3, category: 'bulk', reason: 'top' },
};
export const LowStock: Story = {
  args: {
    name: 'Tomates cœur de bœuf',
    price: 3.95,
    category: 'produce',
    reason: 'expiring',
    stock: 'low',
  },
};
export const Selected: Story = {
  args: { name: 'Clémentines', price: 4.2, category: 'fruit', reason: 'new', selected: true },
};
export const Pinned: Story = {
  args: { name: 'Flocons d’avoine', price: 3.1, category: 'dry', pinned: true },
};
export const OutOfStock: Story = {
  args: { name: 'Courge butternut', price: 2.8, category: 'produce', stock: 'out' },
};
export const PerPiece: Story = {
  args: { name: 'Savon d’Alep', price: 4.9, unit: 'pièce', category: 'dry' },
};
