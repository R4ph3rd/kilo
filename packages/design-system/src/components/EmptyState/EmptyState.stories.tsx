import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { EmptyState } from './EmptyState';

const meta = {
  title: 'Feedback/EmptyState',
  component: EmptyState,
  tags: ['autodocs'],
} satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NoLabels: Story = {
  args: {
    icon: 'printer',
    title: 'Aucune étiquette en attente',
    children: 'Elles arrivent après chaque réception ou prix validé.',
    action: <Button variant="secondary">Voir les prix à valider</Button>,
  },
};
