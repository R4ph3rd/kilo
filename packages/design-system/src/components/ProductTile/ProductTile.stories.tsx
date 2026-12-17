import type { Meta, StoryObj } from '@storybook/react';
import { Grid } from '../Grid/Grid';
import { ProductTile } from './ProductTile';

const meta = {
  title: 'Checkout/ProductTile',
  component: ProductTile,
  tags: ['autodocs'],
} satisfies Meta<typeof ProductTile>;
export default meta;
type Story = StoryObj<typeof meta>;

export const BulkTop: Story = {
  args: { name: 'Lentilles vertes', price: 6_300_000, category: 'bulk', reason: 'top' },
};
export const LowStock: Story = {
  args: {
    name: 'Tomates cœur de bœuf',
    price: 3_950_000,
    category: 'produce',
    reason: 'expiring',
    stock: 'low',
  },
};
export const Selected: Story = {
  args: { name: 'Clémentines', price: 4_200_000, category: 'fruit', reason: 'new', selected: true },
};
export const Pinned: Story = {
  args: { name: 'Flocons d’avoine', price: 3_100_000, category: 'dry', pinned: true },
};
export const OutOfStock: Story = {
  args: { name: 'Courge butternut', price: 2_800_000, category: 'produce', stock: 'out' },
};
export const PerPiece: Story = {
  args: { name: 'Savon d’Alep', price: 4_900_000, unit: 'pièce', category: 'dry' },
};
export const DynamicWithReasonLabel: Story = {
  args: {
    name: 'Amandes entières',
    price: 12_400_000,
    category: 'dry',
    reason: 'top',
    reasonLabel: 'Top de la semaine',
  },
};

const FLUID_TILES = [
  'Lentilles vertes',
  'Clémentines',
  'Tomates',
  'Flocons d’avoine',
  'Courge',
  'Riz',
  'Pommes',
  'Amandes',
];
function FluidGrid({ width }: { width: number }) {
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <Grid min="size-tile-w" gap={3}>
        {FLUID_TILES.map((name) => (
          <ProductTile key={name} name={name} price={4_200_000} fluid />
        ))}
      </Grid>
    </div>
  );
}
/** Fluid tiles in `Grid min="size-tile-w"` at 1280 px: columns stretch to fill, no overlap. */
export const FluidGrid1280: Story = {
  args: { name: 'Grille', price: 0 },
  render: () => <FluidGrid width={1280} />,
};
/** Same grid at 1024 px. */
export const FluidGrid1024: Story = {
  args: { name: 'Grille', price: 0 },
  render: () => <FluidGrid width={1024} />,
};
