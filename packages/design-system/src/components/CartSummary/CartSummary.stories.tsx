import type { Meta, StoryObj } from '@storybook/react';
import { CartSummary } from './CartSummary';

const meta = {
  title: 'Storefront/CartSummary',
  component: CartSummary,
  tags: ['autodocs'],
  args: {
    itemsCount: 3,
    subtotal: 18_450_000,
    ctaLabel: 'Commander',
    note: 'Retrait en magasin, paiement sur place.',
  },
} satisfies Meta<typeof CartSummary>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithWeighedProducts: Story = { args: { estimated: true } };
export const Empty: Story = { args: { itemsCount: 0, subtotal: 0, ctaDisabled: true } };
