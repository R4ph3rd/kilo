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

type DemoProps = Parameters<typeof Demo>[0];

const meta = {
  title: 'Orders/CheckoutContact',
  render: (args) => <Demo {...args} />,
} satisfies Meta<DemoProps>;
export default meta;
type Story = StoryObj<DemoProps>;

export const Desktop: Story = { parameters: desktop };
export const Mobile: Story = { parameters: mobile };
export const WithError: Story = {
  args: { errors: { phone: 'Saisissez un numéro à 10 chiffres.' } },
};
export const Disabled: Story = { args: { disabled: true } };
export const WithoutEmail: Story = { args: { showEmail: false } };
