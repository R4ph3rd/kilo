import type { Meta, StoryObj } from '@storybook/react';
import { StatCard } from './StatCard';

const meta = {
  title: 'Stock and traceability/StatCard',
  component: StatCard,
  tags: ['autodocs'],
} satisfies Meta<typeof StatCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Sales: Story = {
  args: { tone: 'leaf', label: 'Ventes du jour', value: '1 451 €', detail: '86 tickets' },
};
export const Labels: Story = {
  args: { tone: 'blush', label: 'Étiquettes à imprimer', value: '12' },
};
export const Neutral: Story = { args: { label: 'Lots à J-3', value: '4', detail: 'à écouler' } };
