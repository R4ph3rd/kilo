import type { Meta, StoryObj } from '@storybook/react';
import { TicketPanel } from './TicketPanel';

const meta = {
  title: 'Checkout/TicketPanel',
  component: TicketPanel,
  tags: ['autodocs'],
} satisfies Meta<typeof TicketPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithLines: Story = {
  args: {
    number: '0148',
    lines: [
      { id: 'l1', name: 'Lentilles vertes', detail: '0,742 kg × 6,30 €/kg', total: 4_670_000 },
      { id: 'l2', name: 'Tomates cœur de bœuf', detail: '1,215 kg × 3,95 €/kg', total: 4_800_000 },
      { id: 'l3', name: 'Savon d’Alep', detail: '2 × 4,90 €', total: 9_800_000 },
    ],
  },
};
export const WithDiscount: Story = {
  args: { ...WithLines.args, number: '0149', discount: 1_500_000 },
};
export const Empty: Story = { args: { number: '0150' } };
