import type { Meta, StoryObj } from '@storybook/react';
import { CategoryTabs } from './CategoryTabs';

const meta = {
  title: 'Navigation/CategoryTabs',
  component: CategoryTabs,
  tags: ['autodocs'],
} satisfies Meta<typeof CategoryTabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { categories: ['Tout', 'Vrac sec', 'Légumes', 'Fruits', 'Épices', 'Boissons'] },
};
export const Controlled: Story = { args: { ...Default.args, active: 'Fruits' } };
