import type { Meta, StoryObj } from '@storybook/react';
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
