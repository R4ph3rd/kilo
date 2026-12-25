import type { Meta, StoryObj } from '@storybook/react';
import photo from '../../storefront/photos/pommes.jpg';
import { Grid } from '../Grid/Grid';
import { OfferCard } from './OfferCard';

const meta = {
  title: 'Storefront/OfferCard',
  component: OfferCard,
  tags: ['autodocs'],
  args: { title: 'Panier de saison', ctaLabel: 'Ajouter le panier' },
} satisfies Meta<typeof OfferCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Panier: Story = {
  args: {
    category: 'legumes',
    validity: "Jusqu'au 31/12/2026",
    description: 'La sélection du primeur de la semaine.',
    items: ['2 kg de pommes Gala', '1 kg de carottes', '500 g de lentilles vertes'],
    price: 12_000_000,
    originalPrice: 15_000_000,
  },
};
export const PercentOff: Story = {
  args: {
    title: 'Fruits secs',
    category: 'vrac-sale',
    badge: '−20 % en vrac',
    validity: "Jusqu'au 15/01/2027",
    description: 'Amandes, noix et abricots secs, à la pesée.',
    ctaLabel: 'Voir les produits',
  },
};
export const Row: Story = {
  args: {},
  render: () => (
    <Grid min="size-offer-w" gap={4}>
      <OfferCard
        title="Panier de saison"
        category="legumes"
        validity="Jusqu'au 31/12/2026"
        items={['2 kg de pommes', '1 kg de carottes']}
        price={12_000_000}
        originalPrice={15_000_000}
        ctaLabel="Ajouter le panier"
      />
      <OfferCard
        title="Fruits secs"
        category="vrac-sale"
        badge="−20 % en vrac"
        validity="Jusqu'au 15/01/2027"
        ctaLabel="Voir les produits"
      />
    </Grid>
  ),
};
/** Only the first picture carries the AI caption: titles and buttons still line up (K-DSY-041). */
export const RowWithOneAiPhoto: Story = {
  render: () => (
    <Grid min="size-offer-w" gap={4}>
      <OfferCard
        title="Panier de saison"
        imageSrc={photo}
        imageGenerated
        price={12_000_000}
        ctaLabel="Ajouter"
      />
      <OfferCard title="Fruits secs" badge="−20 %" ctaLabel="Voir les produits" />
    </Grid>
  ),
};
/**
 * AI and personal photos in one row (K-DSY-043): from `bp-sm` the AI caption is a strip on the bottom
 * of its picture, so every offer keeps the same picture-to-title gap.
 */
export const MixedPhotoRow: Story = {
  render: () => (
    <Grid min="size-offer-w" gap={4}>
      <OfferCard
        title="Panier de saison"
        imageSrc={photo}
        imageGenerated
        price={12_000_000}
        ctaLabel="Ajouter"
      />
      <OfferCard title="Panier goûter" imageSrc={photo} price={8_000_000} ctaLabel="Ajouter" />
      <OfferCard
        title="Fruits de saison"
        imageSrc={photo}
        badge="−20 %"
        ctaLabel="Voir les produits"
      />
    </Grid>
  ),
};
