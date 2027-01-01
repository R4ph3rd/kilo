import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { ConsentField } from '../ConsentField/ConsentField';
import { ProvisionalNotice } from '../ProvisionalNotice/ProvisionalNotice';
import { TextField } from '../TextField/TextField';
import { AuthCard, type AuthCardProps } from './AuthCard';
import { desk, phone } from '../../storefront/screenStates';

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
const expired = { error: 'Votre session a expiré : connectez-vous à nouveau.' };
export const SessionExpiredPhone: Story = { parameters: phone(), args: expired };
export const SessionExpiredDesktop: Story = { parameters: desk(), args: expired };

/** The sign-in of the store: at checkout (guest allowed) and on the account page (no guest). */
const guest = undefined;
/** Creating an account asks for the name, the phone and the consent as well. */
const signUp = {
  defaultMode: 'signUp' as const,
  labels: { passwordHint: '10 caractères au minimum.' },
  children: (
    <>
      <TextField label="Nom" required />
      <TextField label="Téléphone (facultatif)" type="tel" />
      <ConsentField
        label="J’accepte que le magasin conserve ces informations pour mon compte et mes commandes."
        checked={false}
        onChange={() => {}}
        link={<a href="#confidentialite">Lire la notice sur vos données</a>}
        hint={
          <ProvisionalNotice title="Décision provisoire" compact>
            Vos informations sont conservées 12 mois. Le texte légal et cette durée ne sont pas
            encore validés par le magasin.
          </ProvisionalNotice>
        }
      />
    </>
  ),
};
export const CheckoutPhone: Story = { parameters: phone(), args: {} };
export const CheckoutDesktop: Story = { parameters: desk(), args: {} };
export const CheckoutSignUpPhone: Story = { parameters: phone(), args: signUp };
export const CheckoutSignUpDesktop: Story = { parameters: desk(), args: signUp };
export const AccountSignInPhone: Story = { parameters: phone(), args: { onGuest: guest } };
export const AccountSignInDesktop: Story = { parameters: desk(), args: { onGuest: guest } };
export const AccountSignUpPhone: Story = {
  parameters: phone(),
  args: { ...signUp, onGuest: guest },
};
export const AccountSignUpDesktop: Story = {
  parameters: desk(),
  args: { ...signUp, onGuest: guest },
};
