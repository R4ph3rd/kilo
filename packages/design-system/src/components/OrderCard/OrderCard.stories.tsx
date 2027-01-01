import type { Meta, StoryObj } from '@storybook/react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { OrderCard } from './OrderCard';

const noop = () => {};
import { desk } from '../../storefront/screenStates';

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

/** Orders of the till queue, in their 341 px column. */
const queued = {
  customer: 'Léa Marchand',
  slot: 'Aujourd’hui 17:00',
  lineCount: 2,
  total: 9_800_000,
};
export const TillNew: Story = { parameters: desk(341), args: { ...queued, isNew: true } };
export const TillNewNoName: Story = {
  parameters: desk(341),
  args: { ...queued, isNew: true, customer: undefined, lineCount: 1 },
};
export const TillPreparing: Story = {
  parameters: desk(341),
  args: { ...queued, isNew: true, status: 'accepted' },
};
export const TillReady: Story = {
  parameters: desk(341),
  args: { ...queued, isNew: true, status: 'ready' },
};
export const TillPlaced: Story = { parameters: desk(341), args: queued };
export const TillAccepted: Story = {
  parameters: desk(341),
  args: { ...queued, status: 'accepted' },
};

/** The orders of the till queue as its screens show them. */
const first = {
  ...queued,
  number: 'K-4824',
  customer: undefined,
  slot: 'Demain 10:00',
  lineCount: 1,
  total: 2_100_000,
};
const nadia = {
  ...queued,
  number: 'K-4823',
  customer: 'Nadia Benali',
  slot: 'Aujourd’hui 11:00',
  total: 8_550_000,
};
const longName = {
  ...queued,
  number: 'K-4822',
  customer: 'Jean-Baptiste de la Fontaine-Delacroix',
  slot: 'Aujourd’hui 12:00',
  lineCount: 5,
  total: 39_430_000,
};
export const TillTomorrow: Story = { parameters: desk(341), args: { ...first, isNew: true } };
export const TillReadyNew: Story = {
  parameters: desk(341),
  args: { ...nadia, isNew: true, status: 'ready' },
};
export const TillReadySeen: Story = { parameters: desk(341), args: { ...nadia, status: 'ready' } };
export const TillLongNameNew: Story = {
  parameters: desk(341),
  args: { ...longName, isNew: true, status: 'accepted' },
};
export const TillLongName: Story = {
  parameters: desk(341),
  args: { ...longName, status: 'accepted' },
};
