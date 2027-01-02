import type { Meta, StoryObj } from '@storybook/react';
import { desktop, mobile, summaryLines } from '../../storefront/orderFixtures';
import { desk, phone } from '../../storefront/screenStates';
import { OrderSummary } from './OrderSummary';

const meta = {
  title: 'Orders/OrderSummary',
  component: OrderSummary,
  args: { lines: summaryLines, total: 12_450_000, slot: 'mardi 29/12 à 10:30' },
} satisfies Meta<typeof OrderSummary>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { parameters: desktop };
export const Mobile: Story = { parameters: mobile };
export const Exact: Story = {
  args: { lines: summaryLines.slice(2), total: 7_800_000, slot: undefined },
};

/** The recap of a two-line order, with and without its pick-up slot. */
const two = { lines: summaryLines.slice(0, 2), total: 10_700_000 };
const booked = { ...two, slot: 'lundi 15/06 à 11:00' };
const unbooked = { ...two, slot: undefined };
export const CheckoutPhone: Story = { parameters: phone(), args: booked };
export const CheckoutDesktop: Story = { parameters: desk(), args: booked };
export const CheckoutNoSlotPhone: Story = { parameters: phone(), args: unbooked };
export const CheckoutNoSlotDesktop: Story = { parameters: desk(), args: unbooked };
