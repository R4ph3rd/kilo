import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { EmptyState } from './EmptyState';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Feedback/EmptyState',
  component: EmptyState,
  tags: ['autodocs'],
} satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NoLabels: Story = {
  args: {
    icon: 'printer',
    title: 'Aucune étiquette en attente',
    children: 'Elles arrivent après chaque réception ou prix validé.',
    action: <Button variant="secondary">Voir les prix à valider</Button>,
  },
};

const drawer = {
  icon: 'cart' as const,
  title: 'Votre panier est vide',
  children: 'Ajoutez des produits pour composer votre liste.',
  action: <Button variant="secondary">Voir les produits</Button>,
};
const shelf = {
  icon: 'tag' as const,
  title: 'Aucun produit dans ce rayon',
  children: 'Revenez bientôt : le rayon se remplit chaque semaine.',
  action: undefined,
};
export const CartPhone: Story = { parameters: phone(), args: drawer };
export const CartDesktop: Story = { parameters: desk(), args: drawer };
export const ShelfPhone: Story = { parameters: phone(), args: shelf };
export const ShelfDesktop: Story = { parameters: desk(), args: shelf };
