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
export const LargeGap: Story = { args: { ...WithGap.args, counted: 540_000_000 } };
export const WithVatRows: Story = {
  args: {
    ...WithGap.args,
    counted: 562_300_000,
    vat: [
      { rate: '5,5 %', base: 1_250_000_000, tax: 68_750_000 },
      { rate: '20 %', base: 130_000_000, tax: 26_000_000 },
    ],
  },
};
/** No onClose: the Z is not due yet or the day is already closed, so no close button is rendered. */
export const NotDue: Story = { args: { ...WithGap.args, counted: 562_300_000 } };
export const CountedCashEntry: Story = {
  args: { ...WithGap.args, counted: 0, onCountedChange: () => {} },
};
/** K-DSY-036: figures left, keypad right, stacked when the container is narrower than two columns. */
export const SplitWithKeypad: Story = {
  args: {
    ...WithGap.args,
    layout: 'split',
    counted: 0,
    onCountedChange: () => {},
    onClose: () => {},
    vat: [
      { rate: '5,5 %', base: 1_250_000_000, tax: 68_750_000 },
      { rate: '20 %', base: 130_000_000, tax: 26_000_000 },
    ],
  },
};
/** Day already closed: counted cash shown, no keypad, no button. */
export const SplitClosed: Story = { args: { ...WithGap.args, layout: 'split' } };
