import type { Meta, StoryObj } from '@storybook/react';
import salade from '../../storefront/photos/salade.webp';
import { ProductImage } from '../ProductImage/ProductImage';
import { StoryBlock } from './StoryBlock';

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
