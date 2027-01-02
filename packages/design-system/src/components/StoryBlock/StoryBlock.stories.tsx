import type { Meta, StoryObj } from '@storybook/react';
import salade from '../../storefront/photos/salade.webp';
import { ProductImage } from '../ProductImage/ProductImage';
import { StoryBlock } from './StoryBlock';
import { desk, phone } from '../../storefront/screenStates';
import { Text } from '../Text/Text';

const meta = {
  title: 'Storefront/StoryBlock',
  component: StoryBlock,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof StoryBlock>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithStat: Story = {
  args: {
    headline: "Le vrac, c'est moins d'emballages et plus de goût",
    stat: { value: '70 %', label: 'de nos produits en vrac' },
    media: <ProductImage src={salade} alt="Salade fraîche" category="legumes" fit="contain" fill />,
    children: <p>Servez-vous la quantité exacte, repartez avec votre contenant.</p>,
  },
};

/** The two stories of the home page. */
const bulk = {
  headline: 'Le vrac, c’est moins d’emballages et plus de goût',
  stat: { value: '9', label: 'produits en vrac, vendus à la pesée' },
  media: (
    <ProductImage alt="Produits en vrac" category="vrac-sucre" categoryLabel="Vrac sucré" fill />
  ),
  children: (
    <Text>
      Servez-vous la quantité exacte et repartez avec votre contenant. Le prix affiché est au kilo.
    </Text>
  ),
};
const shelves = {
  side: 'right' as const,
  headline: 'Composez votre liste ici, retrouvez tout en rayon',
  stat: { value: '24', label: 'produits à retrouver en rayon' },
  media: <ProductImage src={salade} alt="Produits frais" category="legumes" fit="contain" fill />,
  children: <Text>Ajoutez vos produits au panier, sans créer de compte, puis servez-vous.</Text>,
};
export const BulkPhone: Story = { parameters: phone(), args: bulk };
export const BulkDesktop: Story = { parameters: desk(), args: bulk };
export const ShelvesPhone: Story = { parameters: phone(), args: shelves };
export const ShelvesDesktop: Story = { parameters: desk(), args: shelves };
