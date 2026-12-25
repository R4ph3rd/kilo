import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { SecretField, type SecretFieldProps } from './SecretField';

const meta = {
  title: 'Forms/SecretField',
  component: SecretField,
  tags: ['autodocs'],
  args: { saved: false, onSave: () => {}, onRemove: () => {} },
} satisfies Meta<typeof SecretField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: { hint: 'La clé est envoyée au serveur et n’est plus jamais affichée.' },
};
export const Saved: Story = { args: { saved: true, onTest: () => {} } };
export const Testing: Story = { args: { saved: true, onTest: () => {}, testing: true } };
export const TestPassed: Story = {
  args: { saved: true, onTest: () => {}, feedback: 'Clé valide' },
};
export const Refused: Story = {
  args: { saved: true, onTest: () => {}, error: 'Clé refusée : remplacez la clé.' },
};
export const Disabled: Story = { args: { saved: true, onTest: () => {}, disabled: true } };

function Controlled(props: SecretFieldProps) {
  const [saved, setSaved] = useState(props.saved);
  return (
    <SecretField
      {...props}
      saved={saved}
      onSave={() => setSaved(true)}
      onRemove={() => setSaved(false)}
    />
  );
}
export const Interactive: Story = { render: (args) => <Controlled {...args} /> };
