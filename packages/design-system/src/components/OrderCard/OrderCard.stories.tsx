import type { Meta, StoryObj } from '@storybook/react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { OrderCard } from './OrderCard';

const noop = () => {};
const meta = {
  title: 'Orders/OrderCard',
  component: OrderCard,
  args: {
    number: 'K-4821',
    customer: 'Camille D.',
    slot: "aujourd'hui 10:30",
    lineCount: 3,
    total: 12_450_000,
    estimated: true,
    status: 'placed',
    onAccept: noop,
    onReady: noop,
    onCollect: noop,
    onCancel: noop,
    onOpen: noop,
  },
} satisfies Meta<typeof OrderCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { parameters: desktop };
export const Mobile: Story = { parameters: mobile };
export const New: Story = { args: { isNew: true } };
export const Accepted: Story = { args: { status: 'accepted' } };
export const Ready: Story = { args: { status: 'ready' } };
export const Busy: Story = { args: { busy: true } };
export const Collected: Story = { args: { status: 'collected', estimated: false } };
export const Cancelled: Story = { args: { status: 'cancelled' } };
