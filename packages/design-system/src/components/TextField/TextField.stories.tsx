import type { Meta, StoryObj } from '@storybook/react';
import { TextField } from './TextField';

const meta = {
  title: 'Forms/TextField',
  component: TextField,
  tags: ['autodocs'],
} satisfies Meta<typeof TextField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Hint: Story = {
  args: { label: 'N° de lot', required: true, defaultValue: 'L2411-07', hint: 'Lu dans le code' },
};
export const Error: Story = {
  args: {
    label: 'DLC / DDM',
    required: true,
    placeholder: 'JJ/MM/AAAA',
    error: 'Obligatoire pour un produit emballé',
  },
};
export const Suffix: Story = {
  args: { label: 'Prix du colis HT', suffix: '€', inputMode: 'decimal', defaultValue: '38,00' },
};
export const Disabled: Story = {
  args: { label: 'N° de lot', defaultValue: 'L2411-07', hint: 'Lu dans le code', disabled: true },
};
