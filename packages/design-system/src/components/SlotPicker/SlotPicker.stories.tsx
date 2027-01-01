import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { days, desktop, mobile } from '../../storefront/orderFixtures';
import { SlotPicker, type PickupDayOption } from './SlotPicker';
import { desk, phone } from '../../storefront/screenStates';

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

/** A week of the store: three days, every hour from 11:00 to 22:00. */
const week: PickupDayOption[] = ['lun. 15/06', 'mar. 16/06', 'mer. 17/06'].map((label, d) => ({
  id: 'w' + d,
  label,
  slots: Array.from({ length: 12 }, (_, i) => ({ id: `w${d}-${i}`, label: `${11 + i}:00` })),
}));
const picker = (value: string | null, error?: string) => () => (
  <SlotPicker days={week} value={value} onChange={() => {}} error={error} />
);
export const WeekPhone: Story = { parameters: phone(), render: picker(null) };
export const WeekDesktop: Story = { parameters: desk(), render: picker(null) };
export const WeekChosenPhone: Story = { parameters: phone(), render: picker('w0-0') };
export const WeekChosenDesktop: Story = { parameters: desk(), render: picker('w0-0') };
export const WeekMissingPhone: Story = {
  parameters: phone(),
  render: picker(null, 'Choisissez un créneau de retrait.'),
};
export const WeekMissingDesktop: Story = {
  parameters: desk(),
  render: picker(null, 'Choisissez un créneau de retrait.'),
};
