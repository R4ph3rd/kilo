import type { Meta, StoryObj } from '@storybook/react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { OrderStatusTimeline } from './OrderStatusTimeline';
import { desk, phone } from '../../storefront/screenStates';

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

/** The tracking page of the store, from acceptance to pick-up or cancellation. */
const order = {
  detail: 'Créneau : lundi 15/06 à 11:00',
  status: 'collected' as const,
  times: { placed: '09:30', accepted: '09:42', ready: '10:15', collected: '11:05' },
};
const cancelled = {
  detail: 'Vous avez annulé cette commande.',
  status: 'cancelled' as const,
  times: { placed: '09:30', cancelled: '09:50' },
};
export const TrackingPhone: Story = { parameters: phone(), args: order };
export const TrackingDesktop: Story = { parameters: desk(), args: order };
export const TrackingCancelledPhone: Story = { parameters: phone(), args: cancelled };
export const TrackingCancelledDesktop: Story = { parameters: desk(), args: cancelled };
