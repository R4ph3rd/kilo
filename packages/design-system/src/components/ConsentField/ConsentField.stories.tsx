import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { ProvisionalNotice } from '../ProvisionalNotice/ProvisionalNotice';
import { ConsentField } from './ConsentField';
import { desk, phone } from '../../storefront/screenStates';

interface DemoProps {
  checked?: boolean;
  disabled?: boolean;
  error?: string;
}

// The args drive the look (disabled, error); without `checked` the box keeps its own state.
function Demo({ checked, disabled, error }: DemoProps) {
  const [own, setOwn] = useState(false);
  return (
    <ConsentField
      label="J'accepte que la boutique utilise mon nom et mon téléphone pour préparer ma commande."
      checked={checked ?? own}
      onChange={setOwn}
      disabled={disabled}
      error={error}
      link={<a href="#confidentialite">Lire la notice de confidentialité</a>}
      hint={
        <ProvisionalNotice compact title="Décision provisoire">
          Texte légal à valider.
        </ProvisionalNotice>
      }
    />
  );
}

const meta = {
  title: 'Orders/ConsentField',
  render: (args) => <Demo {...args} />,
} satisfies Meta<DemoProps>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { parameters: desktop };
export const Mobile: Story = { parameters: mobile };
export const Missing: Story = { args: { error: 'Cochez la case pour envoyer la commande.' } };
export const Disabled: Story = { args: { disabled: true } };

export const CheckoutPhone: Story = { parameters: phone(), args: { checked: false } };
export const CheckoutCheckedPhone: Story = { parameters: phone(), args: { checked: true } };
export const CheckoutDesktop: Story = { parameters: desk(), args: { checked: false } };
export const CheckoutCheckedDesktop: Story = { parameters: desk(), args: { checked: true } };
