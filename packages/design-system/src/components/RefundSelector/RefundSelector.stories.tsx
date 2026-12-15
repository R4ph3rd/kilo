import type { Meta, StoryObj } from '@storybook/react';
import { RefundSelector } from './RefundSelector';

const meta = {
  title: 'Checkout/RefundSelector',
  component: RefundSelector,
  tags: ['autodocs'],
} satisfies Meta<typeof RefundSelector>;
export default meta;
type Story = StoryObj<typeof meta>;

const lines = [
  {
    id: 'l1',
    name: 'Lentilles vertes',
    detail: '0,742 kg × 6,30 €/kg',
    unitAmount: 4_670_000,
    sold: 1,
    weighed: true,
  },
  { id: 'l2', name: 'Savon d’Alep', detail: '3 × 4,90 €', unitAmount: 4_900_000, sold: 3 },
  { id: 'l3', name: 'Œufs x6', detail: '1 × 3,20 €', unitAmount: 3_200_000, sold: 1, refunded: 1 },
];

export const Nothing: Story = { args: { ticket: '0148', lines } };
export const Selected: Story = {
  args: { ticket: '0148', lines, defaultValue: { l1: 1, l2: 2 } },
};
