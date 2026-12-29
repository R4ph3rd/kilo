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

// Stories pass their args on, so that the Figma generator can drive every state.
const meta = {
  title: 'Orders/AuthCard',
  render: (args) => <Demo {...args} />,
} satisfies Meta<Partial<AuthCardProps>>;
export default meta;
type Story = StoryObj<Partial<AuthCardProps>>;

export const Desktop: Story = { parameters: desktop };
export const Mobile: Story = { parameters: mobile };
export const SignUp: Story = { args: { defaultMode: 'signUp' } };
export const Failed: Story = {
  args: { error: 'E-mail ou mot de passe incorrect. Vérifiez puis réessayez.' },
};
export const Sending: Story = { args: { loading: true } };
