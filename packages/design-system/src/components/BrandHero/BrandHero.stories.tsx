import type { Meta, StoryObj } from '@storybook/react';
import citron from '../../storefront/photos/citron.webp';
import pomme from '../../storefront/photos/pomme-rouge.webp';
import { PlateCluster } from '../PlateCluster/PlateCluster';
import { BrandHero } from './BrandHero';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Storefront/BrandHero',
  component: BrandHero,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof BrandHero>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    headline: ['Frais', 'Local', 'En vrac'],
    kicker: ['Nouveau : commandez en ligne', 'Fruits et légumes de saison'],
    ctaLabel: 'Découvrir la boutique',
    ctaHref: '#/produits',
    note: 'Sans compte. Retrait en magasin.',
    stampWord: 'Miam',
    media: (
      <PlateCluster
        plates={[
          { src: pomme, alt: 'Pommes', category: 'fruits' },
          { src: citron, alt: 'Citrons', category: 'fruits' },
        ]}
      />
    ),
  },
};

/** The opening of the home page, before and after online ordering opens. */
const plates = (
  <PlateCluster
    plates={[
      { src: pomme, alt: 'Pommes', category: 'fruits' },
      { src: citron, alt: 'Citrons', category: 'fruits' },
      { src: pomme, alt: 'Pommes', category: 'fruits' },
    ]}
  />
);
const home = {
  headline: ['Frais', 'Local', 'En vrac'],
  kicker: ['Nouveau : composez votre liste ici', 'Retrouvez tout en rayon', 'Du vrac à la pesée'],
  ctaLabel: 'Découvrir la boutique',
  onCta: () => {},
  note: 'Sans compte. Votre liste reste sur votre appareil.',
  stampWord: 'Miam',
  media: plates,
};
const ordering = {
  ...home,
  kicker: ['Nouveau : commandez en ligne', 'Retirez en magasin', 'Du vrac à la pesée'],
  note: 'Avec ou sans compte. Paiement au retrait en magasin.',
};
export const HomePhone: Story = { parameters: phone(390), args: home };
export const HomeDesktop: Story = { parameters: desk(1440), args: home };
export const HomeOrderingPhone: Story = { parameters: phone(390), args: ordering };
export const HomeOrderingDesktop: Story = { parameters: desk(1440), args: ordering };
