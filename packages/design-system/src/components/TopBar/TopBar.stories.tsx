import type { Meta, StoryObj } from '@storybook/react';
import { phone } from '../../storefront/screenStates';
import { Button } from '../Button/Button';
import { TopBar } from './TopBar';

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
