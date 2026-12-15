import type { Meta, StoryObj } from '@storybook/react';
import { WeighingLabel } from './WeighingLabel';

const meta = {
  title: 'Pricing and labels/WeighingLabel',
  component: WeighingLabel,
  tags: ['autodocs'],
} satisfies Meta<typeof WeighingLabel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    name: 'Lentilles vertes',
    weight: '0,742',
    pricePerKg: 6_300_000,
    total: 4_670_000,
    dlc: '30/11/2027',
    lot: 'L2411-07',
    itemCode: '00123',
  },
};
export const NarrowNoBarcodeFields: Story = {
  args: { ...Default.args, widthMm: 58, fontScale: 0.9, fields: { lot: false, pricePerKg: false } },
};
