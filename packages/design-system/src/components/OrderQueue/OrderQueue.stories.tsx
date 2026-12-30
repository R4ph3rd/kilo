import type { Meta, StoryObj } from '@storybook/react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { OrderCard } from '../OrderCard/OrderCard';
import { PageLayout } from '../PageLayout/PageLayout';
import { SideNav } from '../SideNav/SideNav';
import { OrderQueue, type OrderQueueProps } from './OrderQueue';

const noop = () => {};
const actions = { onAccept: noop, onReady: noop, onCollect: noop, onCancel: noop, onOpen: noop };

const filled: OrderQueueProps = {
  incoming: [
    <OrderCard
      key="1"
      number="K-4821"
      customer="Camille D."
      slot="10:30"
      lineCount={3}
      total={12_450_000}
      estimated
      status="placed"
      isNew
      {...actions}
    />,
    <OrderCard
      key="2"
      number="K-4819"
      customer="Sam L."
      slot="11:00"
      lineCount={1}
      total={3_500_000}
      status="placed"
      {...actions}
    />,
  ],
  preparing: [
    <OrderCard
      key="3"
      number="K-4817"
      customer="Alex M."
      slot="11:30"
      lineCount={6}
      total={27_900_000}
      estimated
      status="accepted"
      {...actions}
    />,
  ],
  ready: [
    <OrderCard
      key="4"
      number="K-4802"
      customer="Dominique R."
      slot="09:30"
      lineCount={2}
      total={8_300_000}
      estimated
      status="ready"
      {...actions}
    />,
  ],
};

const till = (p: OrderQueueProps) => (
  <PageLayout
    nav={
      <SideNav
        active="orders"
        badges={{ orders: 2 }}
        items={[
          { id: 'sale', label: 'Caisse', icon: 'grid' },
          { id: 'orders', label: 'Commandes', icon: 'cart' },
          { id: 'stock', label: 'Stock', icon: 'box' },
        ]}
      />
    }
  >
    <OrderQueue {...p} />
  </PageLayout>
);

const meta = {
  title: 'Orders/OrderQueue',
  parameters: { layout: 'fullscreen' },
  render: (args) => till({ ...filled, ...args }),
} satisfies Meta<Partial<OrderQueueProps>>;
export default meta;
type Story = StoryObj<Partial<OrderQueueProps>>;

export const Desktop: Story = { parameters: desktop };
export const Mobile: Story = { parameters: mobile };
export const Empty: Story = {
  parameters: desktop,
  args: { incoming: [], preparing: [], ready: [] },
};
