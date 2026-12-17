import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { SearchField } from '../SearchField/SearchField';
import { StoreHeader } from './StoreHeader';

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
