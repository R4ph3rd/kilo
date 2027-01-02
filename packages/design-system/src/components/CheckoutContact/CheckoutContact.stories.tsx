import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { CheckoutContact } from './CheckoutContact';
import { desk, phone } from '../../storefront/screenStates';

function Demo({
  errors,
  disabled,
  showEmail,
  initial = { name: 'Camille D.', phone: '', email: '' },
}: {
  initial?: { name: string; phone: string; email: string };
  errors?: { name?: string; phone?: string };
  disabled?: boolean;
  showEmail?: boolean;
}) {
  const [values, setValues] = useState(initial);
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

const bothErrors = {
  name: 'Indiquez votre nom (80 caractères au plus).',
  phone: 'Indiquez un numéro de téléphone, par exemple 06 00 00 00 00.',
};
const filled = {
  showEmail: false,
  initial: { name: 'Invité Fictif', phone: '00 00 00 00 01', email: '' },
};
const blank = { showEmail: false, initial: { name: '', phone: '', email: '' } };
export const GuestPhone: Story = { parameters: phone(), args: filled };
export const GuestDesktop: Story = { parameters: desk(), args: filled };
export const GuestBlankPhone: Story = { parameters: phone(), args: blank };
export const GuestBlankDesktop: Story = { parameters: desk(), args: blank };
export const GuestErrorsPhone: Story = {
  parameters: phone(),
  args: { ...blank, errors: bothErrors },
};
export const GuestErrorsDesktop: Story = {
  parameters: desk(),
  args: { ...blank, errors: bothErrors },
};
