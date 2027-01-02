import type { Meta, StoryObj } from '@storybook/react';
import { phone, desk } from '../../storefront/screenStates';
import { Button } from '../Button/Button';
import { TopBar } from './TopBar';

import { Badge } from '../Badge/Badge';

const meta = {
  title: 'Navigation/TopBar',
  component: TopBar,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof TopBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Offline: Story = {
  args: {
    title: 'Caisse',
    store: 'Épicerie du Marché',
    user: 'Camille',
    sync: 'offline',
    pending: 3,
  },
};
export const Synced: Story = {
  args: { title: 'Stock', store: 'Épicerie du Marché', user: 'Camille' },
};

/** The phone used for receiving: the bar beside the navigation rail is 286 px wide. */
const mobile = {
  title: 'Réception',
  store: 'Épicerie du Marché',
  children: (
    <Button variant="ghost" icon="log-out">
      Se déconnecter
    </Button>
  ),
};
export const Phone: Story = { parameters: phone(286), args: mobile };
export const PhoneOffline: Story = {
  parameters: phone(286),
  args: { ...mobile, sync: 'offline', pending: 3 },
};

/** The till: the bar beside the navigation rail, signed in, with its sign-out button. */
const logout = (
  <Button variant="ghost" icon="log-out">
    Se déconnecter
  </Button>
);
const trial = (
  <Badge tone="amber" icon="info">
    Magasin d’essai
  </Badge>
);
const newOrder = (
  <Button variant="secondary" icon="cart">
    Nouvelle commande K-4821
  </Button>
);
const till = { title: 'Vente', store: 'Épicerie du Marché', user: 'Gérante', children: logout };
export const Till: Story = { parameters: desk(1176), args: till };
export const TillOffline: Story = {
  parameters: desk(1176),
  args: { ...till, sync: 'offline', pending: 3 },
};
export const TillSyncing: Story = { parameters: desk(1176), args: { ...till, sync: 'syncing' } };
export const TillNewOrder: Story = {
  parameters: desk(1176),
  args: { ...till, children: [newOrder, logout] },
};
export const TillTrial: Story = {
  parameters: desk(1176),
  args: { ...till, children: [trial, logout] },
};
export const Tablet: Story = { parameters: desk(920), args: till };
export const PhoneFirstRun: Story = {
  parameters: phone(390),
  args: { title: 'Kilo', store: 'Épicerie du Marché', sync: 'offline', pending: 0 },
};
