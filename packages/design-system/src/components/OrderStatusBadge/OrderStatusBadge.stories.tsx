import type { Meta, StoryObj } from '@storybook/react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { Inline } from '../Inline/Inline';
import { OrderStatusBadge } from './OrderStatusBadge';

const all = () => (
  <Inline>
    {(['placed', 'accepted', 'ready', 'collected', 'cancelled'] as const).map((s) => (
      <OrderStatusBadge key={s} status={s} />
    ))}
  </Inline>
);

const meta = {
  title: 'Orders/OrderStatusBadge',
  component: OrderStatusBadge,
} satisfies Meta<typeof OrderStatusBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Placed: Story = { args: { status: 'placed' } };
export const Desktop: Story = { args: { status: 'placed' }, parameters: desktop, render: all };
export const Mobile: Story = { args: { status: 'placed' }, parameters: mobile, render: all };
