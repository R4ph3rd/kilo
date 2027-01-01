import type { Meta, StoryObj } from '@storybook/react';
import { Grid } from '../Grid/Grid';
import { ProductTile } from './ProductTile';
import { desk } from '../../storefront/screenStates';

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

/** Tiles of the till grid: fluid in their column, 218 px at 1280 and 205 px at 1024. */
const tile = { name: 'Barquette de fraises 250 g', price: 3_500_000, unit: 'pièce', fluid: true };
export const TillTop: Story = { parameters: desk(218), args: { ...tile, reason: 'top' } };
export const TillLowStock: Story = {
  parameters: desk(218),
  args: { ...tile, reason: 'expiring', stock: 'low', category: 'fruit', unit: 'kg' },
};
export const TillPlain: Story = { parameters: desk(218), args: { ...tile, category: 'dry' } };
export const TillPinned: Story = {
  parameters: desk(218),
  args: { ...tile, reason: 'top', pinned: true, category: 'dry' },
};
export const TillOutOfStock: Story = {
  parameters: desk(218),
  args: { ...tile, stock: 'out', category: 'produce' },
};
export const TabletTop: Story = { parameters: desk(205), args: { ...tile, reason: 'top' } };
export const TabletLowStock: Story = {
  parameters: desk(205),
  args: { ...tile, reason: 'expiring', stock: 'low', category: 'fruit', unit: 'kg' },
};
export const TabletPlain: Story = { parameters: desk(205), args: { ...tile, category: 'dry' } };
export const TabletPinned: Story = {
  parameters: desk(205),
  args: { ...tile, reason: 'top', pinned: true, category: 'dry' },
};
export const TabletOutOfStock: Story = {
  parameters: desk(205),
  args: { ...tile, stock: 'out', category: 'produce' },
};
