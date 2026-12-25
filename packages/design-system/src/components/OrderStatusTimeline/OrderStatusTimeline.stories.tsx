import type { Meta, StoryObj } from '@storybook/react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { OrderStatusTimeline } from './OrderStatusTimeline';

const meta = {
  title: 'Orders/OrderStatusTimeline',
  component: OrderStatusTimeline,
  args: {
    orderNumber: 'K-4821',
    status: 'accepted',
    times: { placed: '10:02', accepted: '10:14' },
    detail: 'Retrait mardi 29/12 à 10:30.',
  },
} satisfies Meta<typeof OrderStatusTimeline>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { parameters: desktop };
export const Mobile: Story = { parameters: mobile };
export const Placed: Story = { args: { status: 'placed', times: { placed: '10:02' } } };
export const Ready: Story = {
  args: { status: 'ready', times: { placed: '10:02', accepted: '10:14', ready: '10:25' } },
};
export const Collected: Story = {
  args: {
    status: 'collected',
    times: { placed: '10:02', accepted: '10:14', ready: '10:25', collected: '10:41' },
  },
};
export const Cancelled: Story = {
  args: {
    status: 'cancelled',
    times: { placed: '10:02', cancelled: '10:09' },
    detail: 'Annulée par la boutique : produit épuisé.',
  },
};
