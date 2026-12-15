import type { Meta, StoryObj } from '@storybook/react';
import { QuantityStepper } from './QuantityStepper';

const meta = {
  title: 'Forms/QuantityStepper',
  component: QuantityStepper,
  tags: ['autodocs'],
} satisfies Meta<typeof QuantityStepper>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { defaultValue: 2 } };
export const AtMinimum: Story = { args: { defaultValue: 0 } };
