import type { Meta, StoryObj } from '@storybook/react';
import { HeroBanner, type HeroSlide } from './HeroBanner';
import carotte from '../../storefront/photos/carotte.webp';
import poire from '../../storefront/photos/poire.webp';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Storefront/HeroBanner',
  component: HeroBanner,
  tags: ['autodocs'],
  // `slides` is a fixture shared with other stories, not a story.
  excludeStories: ['slides'],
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

const cutOuts: HeroSlide[] = [
  { ...(slides[0] as HeroSlide), imageSrc: poire, imageAlt: 'Poire' },
  // Vrac is a specific product: no image, the slide tone alone (D10).
  slides[1] as HeroSlide,
  { ...(slides[2] as HeroSlide), imageSrc: carotte, imageAlt: 'Carottes' },
];

export const CutOutsDesktop: Story = {
  args: { slides: cutOuts, fit: 'contain' },
  parameters: { viewport: { defaultViewport: 'kiloDesktop' } },
};
export const CutOutsMobile: Story = {
  args: { slides: cutOuts, fit: 'contain' },
  parameters: { viewport: { defaultViewport: 'kiloMobile' } },
};

/** The banners of the demo store: four, the first with its picture. */
const banners: HeroSlide[] = [
  { ...(slides[0] as HeroSlide), ctaLabel: 'Voir le rayon', imageSrc: poire, imageAlt: 'Poires' },
  slides[1] as HeroSlide,
  slides[2] as HeroSlide,
  { ...(slides[2] as HeroSlide), id: 'quatre' },
];
const home = { slides: banners, fit: 'contain' as const, autoplayMs: 7000 };
export const HomePhone: Story = { parameters: phone(), args: home };
export const HomeDesktop: Story = { parameters: desk(), args: home };
