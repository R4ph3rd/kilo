import type { Meta, StoryObj } from '@storybook/react';
import { Chip } from './Chip';

const meta = {
  title: 'Actions/Chip',
  component: Chip,
  tags: ['autodocs'],
} satisfies Meta<typeof Chip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Selected: Story = { args: { defaultSelected: true, count: 14, children: 'En stock' } };
export const WithCount: Story = { args: { count: 3, children: 'À écouler' } };
export const Plain: Story = { args: { children: 'Bio' } };
