import type { Meta, StoryObj } from '@storybook/react';
import { CategoryTabs } from './CategoryTabs';
import { desk } from '../../storefront/screenStates';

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

/** The till categories in their 678 px column, and on a tablet. */
const till = ['Tout', 'Épicerie', 'Fruits', 'Légumes', 'Vrac'];
export const TillAll: Story = { parameters: desk(678), args: { categories: till } };
export const TillOnlyAll: Story = { parameters: desk(678), args: { categories: ['Tout'] } };
export const TabletAll: Story = { parameters: desk(422), args: { categories: ['Tout'] } };
