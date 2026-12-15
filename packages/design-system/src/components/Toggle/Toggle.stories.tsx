import type { Meta, StoryObj } from '@storybook/react';
import { Toggle } from './Toggle';

const meta = {
  title: 'Forms/Toggle',
  component: Toggle,
  tags: ['autodocs'],
} satisfies Meta<typeof Toggle>;
export default meta;
type Story = StoryObj<typeof meta>;

export const On: Story = { args: { label: 'Imprimer le ticket', defaultChecked: true } };
export const Off: Story = { args: { label: 'Tiroir automatique' } };
export const Disabled: Story = { args: { label: 'Tiroir automatique', disabled: true } };
