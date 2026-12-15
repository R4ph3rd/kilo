import type { Meta, StoryObj } from '@storybook/react';
import { HeldTicketList } from './HeldTicketList';

const meta = {
  title: 'Checkout/HeldTicketList',
  component: HeldTicketList,
  tags: ['autodocs'],
} satisfies Meta<typeof HeldTicketList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Two: Story = {
  args: {
    tickets: [
      { id: 't1', number: '0147', lines: 3, total: 19_270_000, heldAt: '10:42' },
      { id: 't2', number: '0149', lines: 1, total: 4_900_000, heldAt: '10:51' },
    ],
  },
};
export const ResumeDisabled: Story = { args: { ...Two.args, resumeDisabled: true } };
export const Empty: Story = { args: { tickets: [] } };
