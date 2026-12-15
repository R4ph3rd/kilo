import type { Meta, StoryObj } from '@storybook/react';
import { SideNav } from './SideNav';

const meta = {
  title: 'Navigation/SideNav',
  component: SideNav,
  tags: ['autodocs'],
} satisfies Meta<typeof SideNav>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { badges: { print: 12, prices: 3 } } };
export const CustomItems: Story = {
  args: {
    active: 'a',
    items: [
      { id: 'a', label: 'Caisse', icon: 'grid' },
      { id: 'b', label: 'Stock', icon: 'box' },
    ],
  },
};
export const Controlled: Story = { args: { active: 'stock' } };
