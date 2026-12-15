import type { Meta, StoryObj } from '@storybook/react';
import { IconButton } from './IconButton';

const meta = {
  title: 'Actions/IconButton',
  component: IconButton,
  tags: ['autodocs'],
} satisfies Meta<typeof IconButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Ghost: Story = { args: { icon: 'trash', label: 'Supprimer' } };
export const Secondary: Story = {
  args: { icon: 'printer', label: 'Imprimer', variant: 'secondary' },
};
export const Primary: Story = { args: { icon: 'x', label: 'Fermer', variant: 'primary' } };
export const Disabled: Story = { args: { icon: 'trash', label: 'Supprimer', disabled: true } };
