import type { Meta, StoryObj } from '@storybook/react';
import { CartSummary } from './CartSummary';
import { desk, phone } from '../../storefront/screenStates';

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

const cart = {
  itemsCount: 4,
  subtotal: 27_800_000,
  estimated: true,
  note: 'Rien n’est envoyé au magasin. Le prix final est confirmé à la caisse.',
  onCta: () => {},
};
const exact = { ...cart, itemsCount: 2, subtotal: 15_000_000, estimated: false };
export const EstimatePhone: Story = { parameters: phone(), args: cart };
export const EstimateDesktop: Story = { parameters: desk(), args: cart };
export const ExactPhone: Story = { parameters: phone(), args: exact };
export const ExactDesktop: Story = { parameters: desk(), args: exact };
