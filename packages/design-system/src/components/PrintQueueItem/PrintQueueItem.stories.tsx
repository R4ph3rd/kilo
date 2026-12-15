import type { Meta, StoryObj } from '@storybook/react';
import { PrintQueueItem } from './PrintQueueItem';

const meta = {
  title: 'Pricing and labels/PrintQueueItem',
  component: PrintQueueItem,
  tags: ['autodocs'],
} satisfies Meta<typeof PrintQueueItem>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Pending: Story = {
  args: { product: 'Lentilles vertes', type: 'Bac', reason: 'nouveau prix', copies: 1 },
};
export const Printed: Story = {
  args: {
    product: 'Muesli maison',
    type: 'Reconditionné',
    reason: 'réception',
    copies: 12,
    status: 'printed',
  },
};
export const Failed: Story = {
  args: { product: 'Lentilles vertes', type: 'Bac', reason: 'nouveau prix', status: 'error' },
};
export const Blocked: Story = {
  args: {
    product: 'Tomates cœur de bœuf',
    type: 'Bac',
    reason: 'nouveau prix',
    blocked: 'Prix à valider',
  },
};

export const CopiesReadOnly: Story = {
  args: { ...Pending.args, copies: 4, copiesReadOnly: true, status: 'printed' },
};
