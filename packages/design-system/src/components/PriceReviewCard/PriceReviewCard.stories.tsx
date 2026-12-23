import type { Meta, StoryObj } from '@storybook/react';
import { Grid } from '../Grid/Grid';
import { PriceReviewCard } from './PriceReviewCard';

const meta = {
  title: 'Pricing and labels/PriceReviewCard',
  component: PriceReviewCard,
  tags: ['autodocs'],
} satisfies Meta<typeof PriceReviewCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    product: 'Tomates cœur de bœuf',
    cause: 'Réception du 15/12 : colis de 6 kg à 14,40 € HT',
    costChange: '+8 %',
    oldPrice: 3_650_000,
    newPrice: 3_950_000,
  },
};
export const Adjusting: Story = {
  args: {
    ...Default.args,
    minPrice: 3_500_000,
    defaultAdjusting: true,
    defaultAdjustValue: '3,90',
  },
};
export const FloorRefusal: Story = {
  args: { ...Default.args, minPrice: 5_700_000, refused: true },
};
export const FloorRefusalInForm: Story = {
  args: { ...Default.args, minPrice: 5_700_000, refused: true, defaultAdjusting: true },
};
export const NoCurrentPrice: Story = {
  args: { ...Default.args, oldPrice: undefined },
};

/** Long name: one line, ellipsis, badge stays on the first line, every card has the same height. */
export const EqualHeightInGrid: Story = {
  args: Default.args,
  render: () => (
    <Grid gap={4} min="size-offer-w">
      <PriceReviewCard
        product="Mélange de graines germées biologiques du Sud-Ouest, sachet vrac"
        cause="Réception du 15/12"
        costChange="+8 %"
        oldPrice={3_650_000}
        newPrice={3_950_000}
      />
      <PriceReviewCard
        product="Riz"
        cause="Réception du 15/12 : nouveau tarif du fournisseur après négociation annuelle"
        costChange="+4 %"
        oldPrice={2_100_000}
        newPrice={2_200_000}
      />
      <PriceReviewCard
        product="Amandes"
        cause="Réception du 14/12"
        costChange="+12 %"
        newPrice={9_900_000}
      />
    </Grid>
  ),
};
