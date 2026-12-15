import type { Meta, StoryObj } from '@storybook/react';
import { QrCode } from './QrCode';

const meta = {
  title: 'Pricing and labels/QrCode',
  component: QrCode,
  tags: ['autodocs'],
} satisfies Meta<typeof QrCode>;
export default meta;
type Story = StoryObj<typeof meta>;

export const BinCode: Story = { args: { value: 'BAC-007', size: 96 } };
