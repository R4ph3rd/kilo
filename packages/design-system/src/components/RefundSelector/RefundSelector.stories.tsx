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

const tenEuros = [
  { id: 'p', name: 'Savon', detail: '3 pièces, payées 10,00 €', unitAmount: 3_333_333, sold: 3 },
];
// Pro-rata half-up of the 10,00 € paid for 3 pieces.
const proRata = (_id: string, qty: number) => Math.round((10_000_000 * qty) / 3 / 10_000) * 10_000;

/** 2 of 3 pieces paid 10,00 € refund 6,67 €. */
export const ProRataTwoOfThree: Story = {
  args: { ticket: '0150', lines: tenEuros, amountOf: proRata, defaultValue: { p: 2 } },
};
/** 3 of 3 refund the full 10,00 €. */
export const ProRataThreeOfThree: Story = {
  args: { ticket: '0150', lines: tenEuros, amountOf: proRata, defaultValue: { p: 3 } },
};
export const CustomLabels: Story = {
  args: {
    ticket: '0148',
    lines,
    defaultValue: { l2: 1 },
    labels: { title: 'Refund of ticket {ticket}', total: 'To refund', confirm: 'Refund {amount}' },
  },
};
export const WithMarker: Story = {
  args: {
    ticket: '0148',
    lines: lines.map((l, i) => (i === 1 ? { ...l, marker: 'Contrôle de stock' } : l)),
  },
};

const methods = [
  { method: 'cash', label: 'Rembourser en espèces {amount}' },
  { method: 'card', label: 'Rembourser par carte {amount}' },
];
/** One button per refund method, « Remettre en stock » checked by default. */
export const ByMethod: Story = {
  args: { ticket: '0148', lines, methods, defaultValue: { l1: 1, l2: 2 } },
};
export const ByMethodNothing: Story = { args: { ticket: '0148', lines, methods } };
export const ByMethodNoRestock: Story = {
  args: { ticket: '0148', lines, methods, defaultValue: { l2: 1 }, defaultRestock: false },
};
