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
    pricePerKg: 6.3,
    total: 4.67,
    dlc: '30/11/2027',
    lot: 'L2411-07',
    itemCode: '00123',
  },
};
