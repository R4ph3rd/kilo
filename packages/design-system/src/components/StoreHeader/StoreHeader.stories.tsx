import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { SearchField } from '../SearchField/SearchField';
import { StoreHeader } from './StoreHeader';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Storefront/StoreHeader',
  component: StoreHeader,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    name: 'Vrac et Primeur',
    cartCount: 3,
    homeHref: '#/',
    search: <SearchField placeholder="Rechercher un produit" fullWidth />,
    onMenuClick: () => {},
  },
} satisfies Meta<typeof StoreHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const EmptyCart: Story = { args: { cartCount: 0 } };
export const WithAccount: Story = {
  args: {
    account: (
      <Button variant="ghost" icon="user">
        Se connecter
      </Button>
    ),
  },
};

/** The header of the store pages: account button, cart with and without its count. */
const store = {
  name: 'Épicerie du Marché',
  accountLabel: 'Se connecter',
  onAccountClick: () => {},
  onMenuClick: undefined,
};
export const CataloguePhone: Story = { parameters: phone(390), args: { ...store, cartCount: 1 } };
export const CatalogueDesktop: Story = { parameters: desk(1440), args: { ...store, cartCount: 1 } };
export const CatalogueEmptyCartPhone: Story = {
  parameters: phone(390),
  args: { ...store, cartCount: 0 },
};
export const CatalogueEmptyCartDesktop: Story = {
  parameters: desk(1440),
  args: { ...store, cartCount: 0 },
};

/** The same header for a customer who is signed in, in a store with a shorter name. */
const signedIn = { ...store, name: 'Boutique Essai', accountLabel: 'Mon compte' };
export const SignedInPhone: Story = { parameters: phone(390), args: { ...signedIn, cartCount: 1 } };
export const SignedInDesktop: Story = {
  parameters: desk(1440),
  args: { ...signedIn, cartCount: 1 },
};
export const SignedInEmptyCartPhone: Story = {
  parameters: phone(390),
  args: { ...signedIn, cartCount: 0 },
};
export const SignedInEmptyCartDesktop: Story = {
  parameters: desk(1440),
  args: { ...signedIn, cartCount: 0 },
};
export const SignedOutShortNamePhone: Story = {
  parameters: phone(390),
  args: { ...signedIn, accountLabel: 'Se connecter', cartCount: 0 },
};
export const SignedOutShortNameDesktop: Story = {
  parameters: desk(1440),
  args: { ...signedIn, accountLabel: 'Se connecter', cartCount: 0 },
};
export const SignedOutShortNameCartPhone: Story = {
  parameters: phone(390),
  args: { ...signedIn, accountLabel: 'Se connecter', cartCount: 3 },
};
export const SignedOutShortNameCartDesktop: Story = {
  parameters: desk(1440),
  args: { ...signedIn, accountLabel: 'Se connecter', cartCount: 3 },
};
