import type { Meta, StoryObj } from '@storybook/react';
import { ShelfLabel } from './ShelfLabel';

const meta = {
  title: 'Pricing and labels/ShelfLabel',
  component: ShelfLabel,
  tags: ['autodocs'],
} satisfies Meta<typeof ShelfLabel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithQr: Story = {
  args: {
    name: 'Lentilles vertes',
    origin: 'France',
    price: 6_300_000,
    allergens: 'traces de gluten',
    binCode: 'BAC-007',
  },
};
export const WithoutQr: Story = { args: { ...WithQr.args, binCode: undefined } };
