import type { Meta, StoryObj } from '@storybook/react';
import { accountOrders, desktop, mobile } from '../../storefront/orderFixtures';
import { AccountOrdersList } from './AccountOrdersList';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Orders/AccountOrdersList',
  component: AccountOrdersList,
  args: { orders: accountOrders, onOpen: () => {} },
} satisfies Meta<typeof AccountOrdersList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { parameters: desktop };
export const Mobile: Story = { parameters: mobile };
export const Empty: Story = { args: { orders: [] } };

const past = ['ready', 'collected', 'cancelled'].map((status, i) => ({
  id: 'p' + i,
  number: 'K-' + (4821 - i * 1200),
  placedAt: '15/06/2026',
  slot: 'lundi 15/06 à 11:00',
  total: 10_700_000,
  estimated: true,
  status: status as 'ready' | 'collected' | 'cancelled',
}));
export const HistoryPhone: Story = { parameters: phone(), args: { orders: past } };
export const HistoryDesktop: Story = { parameters: desk(), args: { orders: past } };
