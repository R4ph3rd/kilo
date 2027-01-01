import type { Meta, StoryObj } from '@storybook/react';
import { SegmentedControl } from './SegmentedControl';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Actions/SegmentedControl',
  component: SegmentedControl,
  tags: ['autodocs'],
} satisfies Meta<typeof SegmentedControl>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SaleMode: Story = {
  args: {
    label: 'Mode de vente',
    options: [
      { value: 'u', label: 'Unité' },
      { value: 'w', label: 'Poids', icon: 'scale' },
      { value: 't', label: 'Vrac avec tare' },
      { value: 'm', label: 'Montant' },
    ],
  },
};

/** The weight choice of a product card and of the product page, and the account choice. */
const grams = {
  label: 'Poids',
  block: true,
  value: '250',
  options: [
    { value: '250', label: '250 g' },
    { value: '500', label: '500 g' },
    { value: '1000', label: '1 kg' },
    { value: '2000', label: '2 kg' },
  ],
};
const access = {
  label: 'Accès au compte',
  block: true,
  value: 'signIn',
  options: [
    { value: 'signIn', label: 'Se connecter' },
    { value: 'signUp', label: 'Créer un compte' },
  ],
};
export const WeightsPhoneCard: Story = { parameters: phone(332), args: grams };
export const WeightsDesktopCard: Story = { parameters: desk(193), args: grams };
export const WeightsNarrowDesktopCard: Story = { parameters: desk(186), args: grams };
export const WeightsPhone: Story = { parameters: phone(), args: grams };
export const WeightsDesktopColumn: Story = { parameters: desk(600), args: grams };
export const AccountPhone: Story = { parameters: phone(324), args: access };
export const AccountDesktop: Story = { parameters: desk(1166), args: access };

/** The choices of the till, at the widths of its screens. */
const saleMode = {
  label: 'Mode de vente',
  options: [
    { value: 'catalogue', label: 'Catalogue', icon: 'grid' as const },
    { value: 'free', label: 'Montant libre', icon: 'edit' as const },
  ],
};
const pricing = {
  label: 'Rubrique',
  block: true,
  options: [
    { value: 'manual', label: 'Saisie manuelle et étiquettes' },
    { value: 'calc', label: 'Calculateur' },
    { value: 'queue', label: 'Prix à valider' },
    { value: 'rules', label: 'Règles' },
    { value: 'history', label: 'Historique' },
  ],
};
const methods = {
  label: 'Moyen de paiement',
  options: [
    { value: 'cash', label: 'Espèces', icon: 'cash' as const },
    { value: 'card', label: 'Carte', icon: 'card' as const },
    { value: 'cheque', label: 'Chèque', icon: 'file-text' as const },
  ],
};
const discount = {
  label: 'Type de remise',
  block: true,
  options: [
    { value: 'percent', label: 'Pourcentage', icon: 'percent' as const },
    { value: 'amount', label: 'Montant', icon: 'cash' as const },
  ],
};
export const TillSaleMode: Story = { parameters: desk(310), args: saleMode };
export const TillPricingTabs: Story = { parameters: desk(1128), args: pricing };
export const TillPayment: Story = { parameters: desk(350), args: methods };
export const TillDiscountKind: Story = { parameters: desk(416), args: discount };
