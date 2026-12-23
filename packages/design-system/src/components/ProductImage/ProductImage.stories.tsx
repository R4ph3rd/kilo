import type { Meta, StoryObj } from '@storybook/react';
import pomme from '../../storefront/photos/pomme-rouge.webp';
import carotte from '../../storefront/photos/carotte.webp';
import { Grid } from '../Grid/Grid';
import { ProductImage } from './ProductImage';

const meta = {
  title: 'Storefront/ProductImage',
  component: ProductImage,
  tags: ['autodocs'],
} satisfies Meta<typeof ProductImage>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Cutout: Story = {
  args: { src: pomme, alt: 'Pomme rouge', category: 'fruits', fit: 'contain' },
};
export const NoImage: Story = {
  args: { alt: 'Lentilles vertes', category: 'vrac-sale', categoryLabel: 'Vrac salé' },
};
export const NoImageTintOnly: Story = {
  args: { alt: 'Lentilles vertes', category: 'vrac-sale' },
};
export const Dimmed: Story = {
  args: { alt: 'Lentilles vertes', category: 'vrac-sale', dimmed: true },
};
export const Ratios: Story = {
  args: { alt: 'Carottes', category: 'legumes' },
  render: () => (
    <Grid min="size-card-w" gap={3}>
      <ProductImage src={carotte} alt="Carottes" category="legumes" fit="contain" ratio="square" />
      <ProductImage
        src={carotte}
        alt="Carottes"
        category="legumes"
        fit="contain"
        ratio="landscape"
      />
      <ProductImage src={carotte} alt="Carottes" category="legumes" fit="contain" ratio="wide" />
    </Grid>
  ),
};
