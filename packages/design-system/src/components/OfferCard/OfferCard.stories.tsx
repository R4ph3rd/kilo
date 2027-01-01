import type { Meta, StoryObj } from '@storybook/react';
import { Grid } from '../Grid/Grid';
import { OfferCard } from './OfferCard';
import { desk, phone } from '../../storefront/screenStates';
import carotte from '../../storefront/photos/carotte.webp';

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

/** The offers of the demo store, on the home page and on their own page. */
const basket = {
  title: 'Panier de légumes de saison',
  categoryLabel: 'Panier',
  validity: 'Jusqu’au 31/01/2027',
  description: 'Une sélection de légumes frais de la semaine, à composer en magasin.',
  items: ['1 kg de Carottes', '500 g de Poireaux', '1 × Courge butternut'],
  price: 6_500_000,
  originalPrice: 7_400_000,
  imageSrc: carotte,
  ctaLabel: 'Voir le panier',
  href: '#/offre',
};
const percent = {
  ...basket,
  title: '−15 % sur les fruits et les amandes',
  categoryLabel: 'Offre',
  badge: '−15 %',
  description: 'Une remise sur une sélection de produits, jusqu’à la fin du mois.',
  items: ['Poires Conférence', 'Clémentines de Corse', 'Amandes entières'],
  price: undefined,
  originalPrice: undefined,
  ctaLabel: 'Voir les produits',
};
const short = {
  ...basket,
  title: 'Panier du jour',
  validity: 'Jusqu’au 13/09/2026',
  description: undefined,
  items: ['1 × Miel de printemps 500 g'],
  imageSrc: undefined,
  category: 'autre' as const,
};
export const HomeBasketPhone: Story = { parameters: phone(), args: basket };
export const HomeBasketDesktop: Story = { parameters: desk(389), args: basket };
export const HomePercentPhone: Story = { parameters: phone(), args: percent };
export const HomePercentDesktop: Story = { parameters: desk(389), args: percent };
export const HomeShortBasketPhone: Story = { parameters: phone(), args: short };
export const HomeShortBasketDesktop: Story = { parameters: desk(389), args: short };
export const PageBasketPhone: Story = {
  parameters: phone(),
  args: { ...basket, href: undefined, ctaLabel: 'Ajouter le panier' },
};
export const PageBasketDesktop: Story = {
  parameters: desk(),
  args: { ...basket, href: undefined, ctaLabel: 'Ajouter le panier' },
};
export const PagePercentPhone: Story = {
  parameters: phone(),
  args: { ...percent, href: undefined },
};
export const PagePercentDesktop: Story = {
  parameters: desk(),
  args: { ...percent, href: undefined },
};
