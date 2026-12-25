import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import lentils from '../../storefront/photos/lentilles.jpg';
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

// Cards of a row line up: prices, weight choices and buttons, whatever the text length.
export const AlignedRow: Story = {
  render: (args) => (
    <Grid min="size-card-w" gap={4}>
      <ProductCard {...args} name="Carottes" description="De saison." />
      <ProductCard
        {...args}
        name="Lentilles vertes du Puy, agriculture biologique"
        description="En vrac, à la pesée. Récolte de l'année, conservation au sec."
        weightOptions={weights}
        weight={500}
        estimatedTotal={3_150_000}
      />
      <ProductCard {...args} name="Miel de fleurs" unit="pièce" price={7_500_000} />
    </Grid>
  ),
};

// K-DSY-042: personal and AI photos in one row. The caption adds no height, so every card keeps the
// same picture-to-name gap.
export const MixedPhotoRow: Story = {
  render: (args) => (
    <Grid min="size-card-w" gap={4}>
      <ProductCard {...args} name="Pommes Gala" imageSrc={lentils} />
      <ProductCard
        {...args}
        name="Lentilles vertes"
        imageSrc={lentils}
        imageGenerated
        price={6_300_000}
        weightOptions={weights}
        weight={500}
        estimatedTotal={3_150_000}
      />
      <ProductCard {...args} name="Lentilles corail" imageSrc={lentils} stock="low" />
    </Grid>
  ),
};

export const AiGeneratedPhoto: Story = {
  args: { name: 'Lentilles vertes', price: 6_300_000, unit: 'kg' },
  render: (args) => (
    <Grid min="size-card-w" gap={3}>
      <ProductCard {...args} imageSrc={lentils} imageGenerated stock="low" />
      <ProductCard {...args} name="Lentilles corail" imageSrc={lentils} />
    </Grid>
  ),
};
