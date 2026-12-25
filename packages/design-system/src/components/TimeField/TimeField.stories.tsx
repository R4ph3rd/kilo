import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { TimeField, type TimeFieldProps } from './TimeField';

function Demo(p: TimeFieldProps) {
  const [v, setV] = useState(p.value);
  return <TimeField {...p} value={v} onChange={setV} />;
}

const meta = {
  title: 'Forms/TimeField',
  component: TimeField,
  tags: ['autodocs'],
  args: { label: 'Ouverture', value: '09:00', onChange: () => {} },
  render: (args) => <Demo {...args} />,
} satisfies Meta<typeof TimeField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { value: '', hint: 'Heure de Paris' } };
export const Invalid: Story = { args: { value: '12:75' } };
export const Error: Story = { args: { error: "La fermeture précède l'ouverture." } };
export const Disabled: Story = { args: { disabled: true } };
