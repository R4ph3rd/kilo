import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { CheckoutContact } from './CheckoutContact';

function Demo({
  errors,
  disabled,
  showEmail,
}: {
  errors?: { phone?: string };
  disabled?: boolean;
  showEmail?: boolean;
}) {
  const [values, setValues] = useState({ name: 'Camille D.', phone: '', email: '' });
  return (
    <CheckoutContact
      values={values}
      onChange={setValues}
      errors={errors}
      disabled={disabled}
      showEmail={showEmail}
    />
  );
}

const meta = { title: 'Orders/CheckoutContact' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { parameters: desktop, render: () => <Demo /> };
export const Mobile: Story = { parameters: mobile, render: () => <Demo /> };
export const WithError: Story = {
  render: () => <Demo errors={{ phone: 'Saisissez un numéro à 10 chiffres.' }} />,
};
export const Disabled: Story = { render: () => <Demo disabled /> };
export const WithoutEmail: Story = { render: () => <Demo showEmail={false} /> };
