import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Stack } from '../Stack/Stack';
import { DateTimeField } from './DateTimeField';

const meta = {
  title: 'Forms/DateTimeField',
  component: DateTimeField,
  tags: ['autodocs'],
  args: { label: 'Début', value: '2026-12-31T08:30', onChange: () => {} },
} satisfies Meta<typeof DateTimeField>;
export default meta;
type Story = StoryObj<typeof meta>;

function Range() {
  const [a, setA] = useState('2026-12-31T08:30');
  const [b, setB] = useState('');
  return (
    <Stack gap={4}>
      <DateTimeField label="Début de l'offre" value={a} onChange={setA} />
      <DateTimeField
        label="Fin de l'offre"
        value={b}
        onChange={setB}
        min={a}
        hint="Après le début."
      />
    </Stack>
  );
}
export const Default: Story = {};
export const Error: Story = { args: { error: 'Choisissez une date future.' } };
export const OfferRange: Story = { render: () => <Range /> };
export const Disabled: Story = { args: { disabled: true } };
