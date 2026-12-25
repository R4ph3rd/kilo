import type { Meta, StoryObj } from '@storybook/react';
import lentils from '../../storefront/photos/lentilles.jpg';
import { Grid } from '../Grid/Grid';
import { ProductImage } from './ProductImage';

const meta = {
  title: 'Storefront/ProductImage',
  component: ProductImage,
  tags: ['autodocs'],
} satisfies Meta<typeof ProductImage>;
export default meta;
type Story = StoryObj<typeof meta>;

export const FallbackIllustration: Story = {
  args: { alt: 'Pommes Gala', category: 'fruits' },
};
export const Dimmed: Story = {
  args: { alt: 'Lentilles vertes', category: 'vrac-sale', dimmed: true },
};
export const Ratios: Story = {
  args: { alt: 'Carottes', category: 'legumes' },
  render: () => (
    <Grid min="size-card-w" gap={3}>
      <ProductImage alt="Carottes" category="legumes" ratio="square" />
      <ProductImage alt="Carottes" category="legumes" ratio="landscape" />
      <ProductImage alt="Carottes" category="legumes" ratio="wide" />
    </Grid>
  ),
};

/** AI-generated photo: badge on the picture, caption under it. */
export const AiGenerated: Story = {
  args: { src: lentils, alt: 'Lentilles vertes', generated: true },
  render: (args) => (
    <Grid min="size-card-w" gap={3}>
      <ProductImage {...args} />
    </Grid>
  ),
};
