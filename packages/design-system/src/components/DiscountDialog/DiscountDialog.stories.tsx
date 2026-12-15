import type { Meta, StoryObj } from '@storybook/react';
import { DiscountDialog } from './DiscountDialog';

const meta = {
  title: 'Checkout/DiscountDialog',
  component: DiscountDialog,
  tags: ['autodocs'],
  args: { inline: true, onModeChange: () => {}, onValueChange: () => {} },
} satisfies Meta<typeof DiscountDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Percent: Story = { args: { mode: 'percent', value: '10', preview: 1_930_000 } };
export const Amount: Story = { args: { mode: 'amount', value: '2,50', preview: 2_500_000 } };
export const Empty: Story = { args: { mode: 'percent', value: '' } };
export const Refused: Story = {
  args: { mode: 'percent', value: '45', error: 'Remise maximale : 30 %' },
};
