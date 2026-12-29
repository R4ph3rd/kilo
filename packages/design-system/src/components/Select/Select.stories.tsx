import type { Meta, StoryObj } from '@storybook/react';
import { Select } from './Select';

const meta = {
  title: 'Forms/Select',
  component: Select,
  tags: ['autodocs'],
} satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Supplier: Story = {
  args: {
    label: 'Fournisseur',
    options: ['Biovrac Ouest', 'Maraîchers de l’Erdre', 'Comptoir des épices'],
  },
};
export const ValueLabelOptions: Story = {
  args: {
    label: 'Fournisseur',
    value: 's2',
    onChange: () => {},
    options: [
      { value: 's1', label: 'Biovrac Ouest' },
      { value: 's2', label: 'Maraîchers de l’Erdre' },
    ],
  },
};
export const Disabled: Story = {
  args: { label: 'Fournisseur', options: ['Biovrac Ouest'], disabled: true },
};
