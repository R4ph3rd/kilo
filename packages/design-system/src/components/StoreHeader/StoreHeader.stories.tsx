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
/** A generated wide wordmark; any ratio is scaled to fit, never cropped. */
const wideLogo = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="96" viewBox="0 0 480 96"><rect width="480" height="96" rx="48" fill="#067a46"/><circle cx="48" cy="48" r="28" fill="#fff"/><circle cx="432" cy="48" r="28" fill="#fff"/></svg>',
)}`;
const tallLogo = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="240" viewBox="0 0 96 240"><rect width="96" height="240" rx="24" fill="#c24100"/></svg>',
)}`;
export const WideLogo: Story = { args: { logo: { src: wideLogo, alt: '' } } };
export const TallLogo: Story = { args: { logo: { src: tallLogo, alt: '' } } };
export const WithAccount: Story = {
  args: {
    account: (
      <Button variant="ghost" icon="user">
        Se connecter
      </Button>
    ),
  },
};
