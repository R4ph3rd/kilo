import type { Meta, StoryObj } from '@storybook/react';
import { ReasonTag } from './ReasonTag';

const meta = {
  title: 'Feedback/ReasonTag',
  component: ReasonTag,
  tags: ['autodocs'],
} satisfies Meta<typeof ReasonTag>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Top: Story = { args: { reason: 'top' } };
export const New: Story = { args: { reason: 'new' } };
export const Expiring: Story = { args: { reason: 'expiring' } };
