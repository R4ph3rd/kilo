import type { Meta, StoryObj } from '@storybook/react';
import { HeroBanner, type HeroSlide } from './HeroBanner';

const meta = {
  title: 'Storefront/HeroBanner',
  component: HeroBanner,
  tags: ['autodocs'],
} satisfies Meta<typeof HeroBanner>;
export default meta;
type Story = StoryObj<typeof meta>;

export const slides: HeroSlide[] = [
  {
    id: 'saison',
    title: 'Les fruits de saison sont arrivés',
    text: 'Pommes, poires et clémentines, cueillies près de chez vous.',
    ctaLabel: 'Voir les fruits',
    category: 'fruits',
    tone: 'blush',
  },
  {
    id: 'vrac',
    title: '-20 % sur les fruits secs en vrac',
    text: "Amandes, noix et abricots, à la pesée, jusqu'au 15/01/2027.",
    ctaLabel: 'Découvrir',
    category: 'vrac-sale',
    tone: 'amber',
  },
  {
    id: 'panier',
    title: 'Le panier de la semaine',
    text: 'Légumes frais, prêt à retirer en magasin.',
    ctaLabel: 'Voir le panier',
    category: 'legumes',
    tone: 'leaf',
  },
];

export const Carousel: Story = { args: { slides } };
export const SingleBanner: Story = { args: { slides: [slides[0] as HeroSlide] } };
export const Autoplay: Story = { args: { slides, autoplayMs: 5000 } };
