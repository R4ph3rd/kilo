import type { Meta, StoryObj } from '@storybook/react';
import { DayClose } from './DayClose';

const meta = {
  title: 'Checkout/DayClose',
  component: DayClose,
  tags: ['autodocs'],
} satisfies Meta<typeof DayClose>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithGap: Story = {
  args: {
    date: '15/12/2026',
    sales: 86,
    lines: [
      ['Espèces', 412_300_000],
      ['Carte', 1_038_750_000],
    ],
    expected: 562_300_000,
    counted: 560_300_000,
  },
};
export const NoGap: Story = { args: { ...WithGap.args, counted: 562_300_000 } };
