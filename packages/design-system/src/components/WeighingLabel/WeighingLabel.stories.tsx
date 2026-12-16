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

/** Code built by core `encodeEmbeddedEan13` (layout 2IIIIIPPPPPPC, 6-digit price). */
export const CoreEan13HighPrice: Story = {
  args: {
    ...Default.args,
    name: 'Safran',
    weight: '0,100',
    pricePerKg: 12_345_000_000,
    total: 1_234_500_000,
    ean13: '2001231234507',
  },
};
export const Ean13Only: Story = {
  args: { ...Default.args, itemCode: undefined, ean13: '2100123004676' },
};
