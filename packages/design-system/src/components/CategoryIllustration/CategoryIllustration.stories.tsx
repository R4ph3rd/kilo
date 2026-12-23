import type { Meta, StoryObj } from '@storybook/react';
import { Grid } from '../Grid/Grid';
import { CategoryIllustration, storeCategories } from './CategoryIllustration';

const meta = {
  title: 'Storefront/CategoryIllustration',
  component: CategoryIllustration,
  tags: ['autodocs'],
} satisfies Meta<typeof CategoryIllustration>;
export default meta;
type Story = StoryObj<typeof meta>;

export const One: Story = { args: { category: 'fruits', label: 'Fruits' } };
export const AllCategories: Story = {
  args: { category: 'fruits' },
  render: () => (
    <Grid min="size-card-w" gap={3}>
      {storeCategories.map((c) => (
        <CategoryIllustration key={c} category={c} label={c} />
      ))}
    </Grid>
  ),
};
