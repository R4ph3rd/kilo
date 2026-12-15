import type { Meta, StoryObj } from '@storybook/react';
import { RepackLabel } from './RepackLabel';

const meta = {
  title: 'Pricing and labels/RepackLabel',
  component: RepackLabel,
  tags: ['autodocs'],
} satisfies Meta<typeof RepackLabel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    name: 'Muesli maison',
    weight: '0,500',
    price: 4_900_000,
    pricePerKg: 9_800_000,
    dlc: '15/03/2027',
    lot: 'INT-1215',
    ingredients: 'flocons d’avoine, raisins secs, noisettes',
    allergens: 'gluten, fruits à coque',
  },
};
export const WideWithFewFields: Story = {
  args: { ...Default.args, widthMm: 90, fontScale: 1.1, fields: { ingredients: false } },
};
