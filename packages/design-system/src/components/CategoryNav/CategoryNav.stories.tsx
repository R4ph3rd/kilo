import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { CategoryNav, type CategoryNavProps } from './CategoryNav';

const meta = {
  title: 'Storefront/CategoryNav',
  component: CategoryNav,
  tags: ['autodocs'],
  args: {
    label: 'Catégories',
    items: [
      { id: 'all', label: 'Tout', count: 128 },
      { id: 'fruits', label: 'Fruits', count: 24 },
      { id: 'legumes', label: 'Légumes', count: 31 },
      { id: 'vrac-sucre', label: 'Vrac sucré', count: 18 },
      { id: 'vrac-sale', label: 'Vrac salé et céréales', count: 22 },
      { id: 'epicerie', label: 'Épicerie', count: 15 },
      { id: 'boissons', label: 'Boissons', count: 9 },
      { id: 'cremerie', label: 'Crèmerie', count: 7 },
      { id: 'hygiene', label: 'Hygiène et maison', count: 2 },
    ],
  },
} satisfies Meta<typeof CategoryNav>;
export default meta;
type Story = StoryObj<typeof meta>;

function Controlled(args: CategoryNavProps) {
  const [v, setV] = useState('legumes');
  return <CategoryNav {...args} value={v} onChange={setV} />;
}
export const Responsive: Story = { render: (args) => <Controlled {...args} /> };
export const ChipsAlways: Story = { args: { layout: 'chips', value: 'all' } };
export const ListAlways: Story = { args: { layout: 'list', value: 'fruits' } };
