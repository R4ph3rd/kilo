import type { Meta, StoryObj } from '@storybook/react';
import { TarePicker } from './TarePicker';

const meta = {
  title: 'Checkout/TarePicker',
  component: TarePicker,
  tags: ['autodocs'],
} satisfies Meta<typeof TarePicker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    containers: [
      { id: 'a', label: 'Sachet kraft', tare: '0,008 kg' },
      { id: 'b', label: 'Bocal 1 L', tare: '0,412 kg' },
      { id: 'c', label: 'Bocal 0,5 L', tare: '0,265 kg' },
      { id: 'd', label: 'Saisir', tare: 'Tare libre' },
    ],
  },
};
export const Controlled: Story = { args: { ...Default.args, value: 'c' } };
export const WithBags: Story = {
  args: {
    containers: [
      { id: 'none', label: 'Sans contenant', tare: '0 g' },
      { id: 'jar', label: 'Bocal 1 L', tare: '412 g' },
    ],
    bags: { kraftGrams: 20, plasticGrams: 8 },
    value: 'bag-kraft',
    typedTare: { label: 'Tare saisie', value: '', onChange: () => undefined },
  },
};
