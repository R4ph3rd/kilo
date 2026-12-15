import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { Banner } from './Banner';

const meta = {
  title: 'Feedback/Banner',
  component: Banner,
  tags: ['autodocs'],
} satisfies Meta<typeof Banner>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Warning: Story = {
  args: {
    tone: 'warning',
    title: 'Lentilles vertes : rupture théorique',
    children: 'Le stock enregistré est à zéro.',
    action: <Button variant="secondary">Vendre quand même</Button>,
  },
};
export const Danger: Story = {
  args: {
    tone: 'danger',
    title: 'Prix sous la marge plancher',
    children: 'Prix minimal : 5,70 €/kg.',
  },
};
export const Success: Story = {
  args: {
    tone: 'success',
    title: 'Réception enregistrée',
    children: '20 lots créés, 12 étiquettes en file.',
  },
};
export const Info: Story = { args: { tone: 'info', title: 'Saisissez 19,27 € sur le TPE' } };
