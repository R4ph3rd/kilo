import type { Meta, StoryObj } from '@storybook/react';
import { Checkbox } from './Checkbox';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Forms/Checkbox',
  component: Checkbox,
  tags: ['autodocs'],
} satisfies Meta<typeof Checkbox>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Checked: Story = { args: { label: 'Étiquette de bac', defaultChecked: true } };
export const Unchecked: Story = { args: { label: 'Étiquette de rayon' } };
export const Disabled: Story = { args: { label: 'Étiquette de colis', disabled: true } };
export const DisabledChecked: Story = {
  args: { label: 'Étiquette de bac', defaultChecked: true, disabled: true },
};

const consent = {
  label: 'J’accepte que le magasin utilise ces informations pour préparer ma commande.',
};
const account = {
  label: 'J’accepte que le magasin conserve ces informations pour mon compte et mes commandes.',
};
export const ConsentPhone: Story = { parameters: phone(), args: consent };
export const ConsentDesktop: Story = { parameters: desk(), args: consent };
export const ConsentCheckedPhone: Story = {
  parameters: phone(),
  args: { ...consent, defaultChecked: true },
};
export const ConsentCheckedDesktop: Story = {
  parameters: desk(),
  args: { ...consent, defaultChecked: true },
};
export const AccountConsentPhone: Story = { parameters: phone(324), args: account };
export const AccountConsentDesktop: Story = { parameters: desk(), args: account };
