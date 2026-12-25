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

const meta = { title: 'Orders/OrderStatusBadge' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { parameters: desktop, render: all };
export const Mobile: Story = { parameters: mobile, render: all };
