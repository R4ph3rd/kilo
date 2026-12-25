import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { days, desktop, mobile } from '../../storefront/orderFixtures';
import { SlotPicker, type PickupDayOption } from './SlotPicker';

function Demo({ list = days, error }: { list?: PickupDayOption[]; error?: string }) {
  const [value, setValue] = useState<string | null>(null);
  return <SlotPicker days={list} value={value} onChange={setValue} error={error} />;
}

const meta = { title: 'Orders/SlotPicker' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { parameters: desktop, render: () => <Demo /> };
export const Mobile: Story = { parameters: mobile, render: () => <Demo /> };
export const FullDay: Story = {
  render: () => (
    <Demo
      list={[
        { id: 'x', label: 'sam. 26/12', slots: [{ id: 'a', label: '10:00', disabled: true }] },
      ]}
    />
  ),
};
export const NoDays: Story = { render: () => <Demo list={[]} /> };
export const Missing: Story = { render: () => <Demo error="Choisissez un créneau de retrait." /> };
