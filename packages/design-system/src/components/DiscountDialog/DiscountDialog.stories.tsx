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
export const WithPresets: Story = {
  args: {
    mode: 'percent',
    value: '50',
    preview: 4_000_000,
    presets: [
      { id: 'gaspi', label: 'Anti-gaspi', mode: 'percent', value: '50' },
      { id: 'week', label: 'Offre de la semaine', mode: 'percent', value: '10' },
      { id: 'geste', label: 'Geste commercial', mode: 'amount', value: '2,50' },
    ],
  },
};
export const Empty: Story = { args: { mode: 'percent', value: '' } };
export const Refused: Story = {
  args: { mode: 'percent', value: '45', error: 'Remise maximale : 30 %' },
};
