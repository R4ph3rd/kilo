import type { Meta, StoryObj } from '@storybook/react';
import { Barcode } from './Barcode';

const meta = {
  title: 'Pricing and labels/Barcode',
  component: Barcode,
  tags: ['autodocs'],
} satisfies Meta<typeof Barcode>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Ean13: Story = { args: { digits: '210012304670' } };
