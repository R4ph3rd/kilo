import type { Meta, StoryObj } from '@storybook/react';
import { SegmentedControl } from './SegmentedControl';

const meta = {
  title: 'Actions/SegmentedControl',
  component: SegmentedControl,
  tags: ['autodocs'],
} satisfies Meta<typeof SegmentedControl>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SaleMode: Story = {
  args: {
    label: 'Mode de vente',
    options: [
      { value: 'u', label: 'Unité' },
      { value: 'w', label: 'Poids', icon: 'scale' },
      { value: 't', label: 'Vrac avec tare' },
      { value: 'm', label: 'Montant' },
    ],
  },
};
export const Disabled: Story = {
  args: { ...SaleMode.args, disabled: true },
};
