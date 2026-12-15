import type { Meta, StoryObj } from '@storybook/react';
import { PriceBreakdown } from './PriceBreakdown';

const meta = {
  title: 'Pricing and labels/PriceBreakdown',
  component: PriceBreakdown,
  tags: ['autodocs'],
} satisfies Meta<typeof PriceBreakdown>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Accepted: Story = {
  args: {
    rows: [
      ['Colis', '10 kg · 38,00 € HT'],
      ['Freinte', '2 %'],
      ['Coût de revient', '3,88 €/kg'],
      ['Marque cible', '35 %'],
      ['TVA', '5,5 %'],
      ['Prix calculé TTC', '6,29 €/kg'],
    ],
    rounded: 6_300_000,
    realMargin: '35,1 %',
    targetMargin: '35 %',
    floorPrice: 5_700_000,
  },
};
export const BelowFloor: Story = { args: { ...Accepted.args, rounded: 5_500_000 } };
