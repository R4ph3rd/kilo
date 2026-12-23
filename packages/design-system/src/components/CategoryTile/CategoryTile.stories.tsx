import type { Meta, StoryObj } from '@storybook/react';
import { Grid } from '../Grid/Grid';
import { storeCategories } from '../CategoryIllustration/CategoryIllustration';
import { CategoryTile } from './CategoryTile';
import pomme from '../../storefront/photos/pomme-rouge.webp';

const meta = {
  title: 'Storefront/CategoryTile',
  component: CategoryTile,
  tags: ['autodocs'],
  args: { label: 'Fruits', category: 'fruits', href: '#/fruits', count: 24 },
} satisfies Meta<typeof CategoryTile>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithCutOut: Story = { args: { imageSrc: pomme } };
export const WithoutCount: Story = { args: { count: undefined } };
export const Rayons: Story = {
  render: () => (
    <Grid min="size-card-w" gap={4}>
      {storeCategories.map((c, i) => (
        <CategoryTile key={c} label={c} category={c} href={'#/' + c} count={i * 3 + 1} />
      ))}
    </Grid>
  ),
};
