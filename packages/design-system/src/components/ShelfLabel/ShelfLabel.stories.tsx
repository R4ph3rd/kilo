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
export const SmallPaperLargeFont: Story = {
  args: { ...WithQr.args, widthMm: 60, fontScale: 0.8 },
};
export const WithLogoAndFewFields: Story = {
  args: {
    ...WithQr.args,
    logoSrc:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="96" height="28"><rect width="96" height="28" fill="black"/></svg>',
    logoAlt: 'Logo du magasin',
    fields: { allergens: false, qr: false },
  },
};
/** The QR holds what the scanner reads, the text under it what a person reads. */
export const BinQrWithReadableCode: Story = {
  args: { ...WithQr.args, binCode: 'kilo:bin:BAC-007', binText: 'BAC-007' },
};
/** The longest code a bin can have (64 characters). */
export const LongestBinCode: Story = {
  args: {
    ...WithQr.args,
    binCode: `kilo:bin:${'BAC-0007'.repeat(8)}`,
    binText: 'BAC-0007'.repeat(8),
  },
};
