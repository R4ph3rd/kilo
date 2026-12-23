import type { Meta, StoryObj } from '@storybook/react';
import { Button } from './Button';

const meta = {
  title: 'Actions/Button',
  component: Button,
  tags: ['autodocs'],
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = { args: { children: 'Valider la réception' } };
export const Secondary: Story = {
  args: { variant: 'secondary', icon: 'pause', children: 'En attente' },
};
export const Ghost: Story = { args: { variant: 'ghost', children: 'Ignorer' } };
export const Danger: Story = { args: { variant: 'danger', icon: 'trash', children: 'Supprimer' } };
export const Disabled: Story = { args: { disabled: true, children: 'Indisponible' } };
export const Large: Story = {
  args: { size: 'lg', icon: 'printer', children: 'Imprimer 12 étiquettes' },
};
export const Pay: Story = {
  args: { variant: 'pay', size: 'xl', block: true, children: 'Encaisser 24,60 €' },
};
export const IconEnd: Story = {
  args: { variant: 'secondary', iconEnd: 'external', children: 'Ouvrir le design system' },
};
export const Small: Story = {
  args: { size: 'sm', variant: 'secondary', icon: 'edit', children: 'Modifier' },
};
export const DangerOutline: Story = {
  args: { size: 'sm', variant: 'danger-outline', children: 'Supprimer' },
};
