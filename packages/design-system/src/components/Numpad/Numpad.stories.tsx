import type { Meta, StoryObj } from '@storybook/react';
import { Numpad } from './Numpad';

const meta = {
  title: 'Forms/Numpad',
  component: Numpad,
  tags: ['autodocs'],
} satisfies Meta<typeof Numpad>;
export default meta;
type Story = StoryObj<typeof meta>;

export const FreeAmount: Story = { args: { label: 'Montant libre', defaultValue: '4,50' } };
export const Weight: Story = { args: { label: 'Poids', unit: 'kg', decimals: 3 } };
