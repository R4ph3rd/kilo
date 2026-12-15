import type { Meta, StoryObj } from '@storybook/react';
import { Toast } from './Toast';

const meta = {
  title: 'Feedback/Toast',
  component: Toast,
  tags: ['autodocs'],
} satisfies Meta<typeof Toast>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithAction: Story = {
  args: { actionLabel: 'Annuler', children: 'Ticket 0148 mis en attente' },
};
export const Plain: Story = { args: { children: 'Ligne ajoutée' } };
