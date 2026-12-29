import type { Meta, StoryObj } from '@storybook/react';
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
export const Outdated: Story = {
  args: { ...Offline.args, sync: 'outdated', pending: 12 },
};
