import type { Meta, StoryObj } from '@storybook/react';
import { DlcBadge } from './DlcBadge';

const meta = {
  title: 'Stock and traceability/DlcBadge',
  component: DlcBadge,
  tags: ['autodocs'],
} satisfies Meta<typeof DlcBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Overdue: Story = { args: { days: -1, date: '14/12' } };
export const Escalated: Story = { args: { days: 3, date: '18/12' } };
export const Fine: Story = { args: { days: 120, date: '14/04/27' } };
