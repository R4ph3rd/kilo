import type { Meta, StoryObj } from '@storybook/react';
import { ProvisionalNotice } from './ProvisionalNotice';

const meta = {
  title: 'Feedback/ProvisionalNotice',
  component: ProvisionalNotice,
  tags: ['autodocs'],
  args: {
    title: 'Décision provisoire',
    children: 'Les tickets sont émis sans certification fiscale en attendant la décision.',
  },
} satisfies Meta<typeof ProvisionalNotice>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithTag: Story = { args: { tag: 'en cours de validation' } };
export const Compact: Story = {
  args: { compact: true, children: 'Code de remise provisoire.', tag: 'en cours de validation' },
};
export const CompactNoTag: Story = { args: { compact: true } };
