import type { Meta, StoryObj } from '@storybook/react';
import { ProductTile } from '../ProductTile/ProductTile';
import { Panel } from './Panel';

const meta = {
  title: 'Layout/Panel',
  component: Panel,
  tags: ['autodocs'],
} satisfies Meta<typeof Panel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    title: 'Zone épinglée',
    children: <ProductTile name="Flocons d’avoine" price={3_100_000} category="dry" pinned />,
  },
};
export const Sunken: Story = { args: { ...Default.args, tone: 'sunken' } };
