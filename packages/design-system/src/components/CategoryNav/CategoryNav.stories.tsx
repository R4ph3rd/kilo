import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { CategoryNav, type CategoryNavProps } from './CategoryNav';
import { desk, phone } from '../../storefront/screenStates';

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

/** The departments of the demo store: chips on a phone, a list beside the grid on a desktop. */
const departments = [
  ['all', 'Tout', 24],
  ['fruits', 'Fruits', 4],
  ['legumes', 'Légumes', 4],
  ['vrac-sucre', 'Vrac sucré', 3],
  ['vrac-sale', 'Vrac salé', 4],
  ['epicerie', 'Épicerie', 3],
  ['thes', 'Thés et cafés', 2],
  ['cremerie', 'Crèmerie', 2],
  ['hygiene', 'Hygiène', 1],
  ['divers', 'Divers', 1],
].map(([id, label, count]) => ({ id: String(id), label: String(label), count: Number(count) }));
const rayons = (value: string) => ({ items: departments, value });
export const DepartmentAllPhone: Story = { parameters: phone(), args: rayons('all') };
export const DepartmentAllDesktop: Story = { parameters: desk(240), args: rayons('all') };
export const DepartmentFruitsPhone: Story = { parameters: phone(), args: rayons('fruits') };
export const DepartmentFruitsDesktop: Story = { parameters: desk(240), args: rayons('fruits') };
export const DepartmentVegetablesPhone: Story = { parameters: phone(), args: rayons('legumes') };
export const DepartmentVegetablesDesktop: Story = {
  parameters: desk(240),
  args: rayons('legumes'),
};
