import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { AuthCard, type AuthCardProps } from './AuthCard';

function Demo(p: Partial<AuthCardProps>) {
  const [values, setValues] = useState({ email: '', password: '' });
  return (
    <AuthCard values={values} onChange={setValues} onSubmit={() => {}} onGuest={() => {}} {...p} />
  );
}

const meta = { title: 'Orders/AuthCard' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { parameters: desktop, render: () => <Demo /> };
export const Mobile: Story = { parameters: mobile, render: () => <Demo /> };
export const SignUp: Story = { render: () => <Demo defaultMode="signUp" /> };
export const Failed: Story = {
  render: () => <Demo error="E-mail ou mot de passe incorrect. Vérifiez puis réessayez." />,
};
export const Sending: Story = { render: () => <Demo loading /> };
