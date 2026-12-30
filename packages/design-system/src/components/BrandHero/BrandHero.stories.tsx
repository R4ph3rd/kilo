import type { Meta, StoryObj } from '@storybook/react';
import citron from '../../storefront/photos/citron.webp';
import pomme from '../../storefront/photos/pomme-rouge.webp';
import { PlateCluster } from '../PlateCluster/PlateCluster';
import { BrandHero } from './BrandHero';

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
