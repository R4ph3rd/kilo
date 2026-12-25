import type { Meta, StoryObj } from '@storybook/react';
import { accountOrders, desktop, mobile } from '../../storefront/orderFixtures';
import { AccountOrdersList } from './AccountOrdersList';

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
