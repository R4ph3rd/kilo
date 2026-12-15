import type { Meta, StoryObj } from '@storybook/react';
import { TicketLine } from './TicketLine';

const meta = {
  title: 'Checkout/TicketLine',
  component: TicketLine,
  tags: ['autodocs'],
} satisfies Meta<typeof TicketLine>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Active: Story = {
  args: { name: 'Lentilles vertes', detail: '0,742 kg × 6,30 €/kg', total: 4_670_000 },
};
export const Voided: Story = {
  args: { name: 'Œufs x6', detail: '1 × 3,20 €', total: 3_200_000, voided: true },
};
export const WithDiscount: Story = {
  args: { name: 'Riz basmati', detail: '1 × 4,00 €', total: 3_500_000, discount: 500_000 },
};
export const BulkWithTareAndOrigin: Story = {
  args: {
    name: 'Lentilles vertes',
    detail: '0,742 kg × 6,30 €/kg',
    total: 4_670_000,
    tare: '0,412',
    net: '0,742',
    origin: 'France',
  },
};
