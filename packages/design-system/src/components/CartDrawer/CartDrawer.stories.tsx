import type { Meta, StoryObj } from '@storybook/react';
import { CartLine } from '../CartLine/CartLine';
import { CartSummary } from '../CartSummary/CartSummary';
import { EmptyState } from '../EmptyState/EmptyState';
import { CartDrawer } from './CartDrawer';

const meta = {
  title: 'Storefront/CartDrawer',
  component: CartDrawer,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: { open: true, title: 'Votre panier', onClose: () => {}, children: null },
} satisfies Meta<typeof CartDrawer>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithLines: Story = {
  args: {
    children: (
      <>
        <CartLine
          name="Pommes Gala"
          category="fruits"
          unit="pièce"
          unitPrice={1_250_000}
          quantity={2}
          lineTotal={2_500_000}
          onQuantityChange={() => {}}
          onRemove={() => {}}
        />
        <CartLine
          name="Lentilles vertes du Puy"
          category="vrac-sale"
          unit="kg"
          unitPrice={6_300_000}
          weightOptions={[
            { value: 250, label: '250 g' },
            { value: 500, label: '500 g' },
            { value: 1000, label: '1 kg' },
          ]}
          weight={500}
          estimated
          lineTotal={3_150_000}
          onWeightChange={() => {}}
          onRemove={() => {}}
        />
      </>
    ),
    footer: (
      <CartSummary
        itemsCount={2}
        subtotal={5_650_000}
        estimated
        ctaLabel="Commander"
        onCta={() => {}}
      />
    ),
  },
};
export const Empty: Story = {
  args: {
    children: (
      <EmptyState title="Votre panier est vide" icon="cart">
        Ajoutez des produits depuis la boutique.
      </EmptyState>
    ),
  },
};
export const FullScreenOnMobile: Story = { args: { ...WithLines.args, fullScreenOnMobile: true } };
