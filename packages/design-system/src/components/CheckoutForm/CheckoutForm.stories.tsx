import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { days, desktop, mobile } from '../../storefront/orderFixtures';
import { CheckoutContact } from '../CheckoutContact/CheckoutContact';
import { ConsentField } from '../ConsentField/ConsentField';
import { OrderSummary } from '../OrderSummary/OrderSummary';
import { ProvisionalNotice } from '../ProvisionalNotice/ProvisionalNotice';
import { SlotPicker } from '../SlotPicker/SlotPicker';
import { Container } from '../Container/Container';
import { ProductDetail } from '../ProductDetail/ProductDetail';
import { summaryLines } from '../../storefront/orderFixtures';
import { CheckoutForm } from './CheckoutForm';

interface CheckoutDemoProps {
  loading?: boolean;
  disabled?: boolean;
  error?: string;
}

function Checkout({ loading, disabled, error }: CheckoutDemoProps) {
  const [values, setValues] = useState({ name: 'Camille D.', phone: '', email: '' });
  const [slot, setSlot] = useState<string | null>('d1-10:30');
  const [consent, setConsent] = useState(false);
  return (
    <Container gap={6}>
      <h1 className="title">Finaliser la commande</h1>
      <ProductDetail
        media={<OrderSummary lines={summaryLines} total={12_450_000} slot="samedi 26/12 à 10:30" />}
      >
        <CheckoutForm
          submitLabel="Commander"
          onSubmit={() => {}}
          loading={loading}
          disabled={disabled}
          error={error}
        >
          <CheckoutContact values={values} onChange={setValues} />
          <SlotPicker days={days} value={slot} onChange={setSlot} />
          <ConsentField
            label="J'accepte que la boutique utilise mon nom et mon téléphone pour préparer ma commande."
            checked={consent}
            onChange={setConsent}
            link={<a href="#confidentialite">Lire la notice de confidentialité</a>}
            hint={
              <ProvisionalNotice compact title="Décision provisoire">
                Données effacées 24 mois après la dernière commande.
              </ProvisionalNotice>
            }
          />
        </CheckoutForm>
      </ProductDetail>
    </Container>
  );
}

type CheckoutArgs = Parameters<typeof Checkout>[0];

const meta = {
  title: 'Orders/Checkout',
  parameters: { layout: 'fullscreen' },
  render: (args) => <Checkout {...args} />,
} satisfies Meta<CheckoutArgs>;
export default meta;
type Story = StoryObj<CheckoutArgs>;

export const Desktop: Story = { parameters: desktop };
export const Mobile: Story = { parameters: mobile };
export const Sending: Story = { parameters: mobile, args: { loading: true } };
export const Failed: Story = {
  parameters: mobile,
  args: { error: "Le créneau vient d'être complet. Choisissez-en un autre." },
};
export const Disabled: Story = { parameters: mobile, args: { disabled: true } };
