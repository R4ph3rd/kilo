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
      ['Espèces', 412.3],
      ['Carte', 1038.75],
    ],
    expected: 562.3,
    counted: 560.3,
  },
};
export const NoGap: Story = { args: { ...WithGap.args, counted: 562.3 } };
