import type { Meta, StoryObj } from '@storybook/react';
import { Stack } from '../Stack/Stack';
import { PriceTag } from './PriceTag';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Storefront/PriceTag',
  component: PriceTag,
  tags: ['autodocs'],
} satisfies Meta<typeof PriceTag>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PerKilo: Story = { args: { price: 6_300_000, unit: 'kg' } };
export const PerPiece: Story = { args: { price: 1_250_000, unit: 'pièce' } };
export const Promo: Story = { args: { price: 8_000_000, promoPrice: 6_000_000, unit: 'kg' } };
export const Large: Story = { args: { price: 14_900_000, size: 'lg' } };
export const All: Story = {
  args: { price: 6_300_000 },
  render: () => (
    <Stack gap={4}>
      <PriceTag price={6_300_000} unit="kg" />
      <PriceTag price={1_250_000} unit="pièce" />
      <PriceTag price={8_000_000} promoPrice={6_000_000} unit="kg" size="lg" />
    </Stack>
  ),
};

/** A promotion as it reads in an offer, a narrow card and a page. */
const promo = { price: 7_400_000, promoPrice: 6_500_000, size: 'lg' as const };
const perKilo = { price: 3_900_000, promoPrice: 3_300_000, unit: 'kg' as const };
export const OfferPhone: Story = { parameters: phone(324), args: promo };
export const OfferDesktop: Story = { parameters: desk(1166), args: promo };
export const CardPhone: Story = { parameters: phone(188), args: perKilo };
export const CardDesktop: Story = { parameters: desk(186), args: perKilo };
