import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import pomme from '../../storefront/photos/pomme-rouge.webp';
import poire from '../../storefront/photos/poire.webp';
import carotte from '../../storefront/photos/carotte.webp';
import citron from '../../storefront/photos/citron.webp';
import { Grid } from '../Grid/Grid';
import { ProductCard, type ProductCardProps } from './ProductCard';

const meta = {
  title: 'Storefront/ProductCard',
  component: ProductCard,
  tags: ['autodocs'],
  args: {
    name: 'Pommes Gala',
    description: 'Croquantes et sucrées, cueillies à moins de 50 km.',
    price: 3_200_000,
    unit: 'kg',
    category: 'fruits',
    imageSrc: pomme,
  },
} satisfies Meta<typeof ProductCard>;
export default meta;
type Story = StoryObj<typeof meta>;

const weights = [
  { value: 250, label: '250 g' },
  { value: 500, label: '500 g' },
  { value: 1000, label: '1 kg' },
];

export const InStock: Story = {};
export const LowStock: Story = { args: { stock: 'low' } };
export const OutOfStock: Story = { args: { stock: 'out' } };
export const Promo: Story = { args: { price: 4_000_000, promoPrice: 3_200_000 } };
export const InCart: Story = { args: { unit: 'pièce', price: 1_250_000, quantity: 2 } };
export const Weighed: Story = {
  args: {
    name: 'Lentilles vertes du Puy',
    category: 'vrac-sale',
    categoryLabel: 'Vrac salé',
    imageSrc: undefined,
    description: 'En vrac, à la pesée.',
    price: 6_300_000,
    weightOptions: weights,
    weight: 500,
    estimatedTotal: 3_150_000,
  },
};

function Interactive(args: ProductCardProps) {
  const [q, setQ] = useState(0);
  const [w, setW] = useState(500);
  const [k, setK] = useState(0);
  return (
    <Grid min="size-card-w" gap={4}>
      <ProductCard
        {...args}
        unit="pièce"
        price={1_250_000}
        quantity={q}
        onAdd={() => {
          setQ(1);
          setK(k + 1);
        }}
        onQuantityChange={setQ}
        feedback={k ? 'Ajouté au panier' : undefined}
        feedbackKey={k}
      />
      <ProductCard
        {...args}
        name="Amandes entières"
        category="vrac-sale"
        categoryLabel="Vrac salé"
        imageSrc={undefined}
        price={14_900_000}
        unit="kg"
        weightOptions={weights}
        weight={w}
        onWeightChange={setW}
        estimatedTotal={(14_900_000 / 1000) * w}
      />
    </Grid>
  );
}
export const Interactive_: Story = { name: 'Interactive', render: (a) => <Interactive {...a} /> };

/** Produce with transparent cut-outs next to épicerie and vrac products that have no picture: the grid stays aligned. */
export const MixedGrid: Story = {
  render: () => (
    <Grid min="size-card-w" gap={4}>
      <ProductCard
        name="Pommes Gala"
        category="fruits"
        imageSrc={pomme}
        price={3_200_000}
        unit="kg"
      />
      <ProductCard
        name="Poires Conférence"
        category="fruits"
        imageSrc={poire}
        price={3_900_000}
        promoPrice={3_100_000}
        unit="kg"
        stock="low"
      />
      <ProductCard
        name="Carottes"
        category="legumes"
        imageSrc={carotte}
        price={1_250_000}
        unit="kg"
      />
      <ProductCard
        name="Citrons"
        category="fruits"
        imageSrc={citron}
        price={3_800_000}
        unit="kg"
        stock="out"
      />
      <ProductCard
        name="Lentilles vertes du Puy"
        category="vrac-sale"
        categoryLabel="Vrac salé"
        price={6_300_000}
        unit="kg"
        weightOptions={weights}
        weight={500}
        estimatedTotal={3_150_000}
      />
      <ProductCard
        name="Fraises tagada"
        category="vrac-sucre"
        categoryLabel="Vrac sucré"
        price={12_500_000}
        unit="kg"
        weightOptions={weights}
        weight={250}
      />
      <ProductCard
        name="Jus de pomme"
        category="boissons"
        categoryLabel="Boissons"
        price={3_450_000}
        unit="pièce"
      />
      <ProductCard name="Lait fermier" category="cremerie" price={1_950_000} unit="pièce" />
    </Grid>
  ),
};
