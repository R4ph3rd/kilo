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
