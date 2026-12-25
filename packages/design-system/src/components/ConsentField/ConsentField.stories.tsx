import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { desktop, mobile } from '../../storefront/orderFixtures';
import { ProvisionalNotice } from '../ProvisionalNotice/ProvisionalNotice';
import { ConsentField } from './ConsentField';

function Demo({ error }: { error?: string }) {
  const [checked, setChecked] = useState(false);
  return (
    <ConsentField
      label="J'accepte que la boutique utilise mon nom et mon téléphone pour préparer ma commande."
      checked={checked}
      onChange={setChecked}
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

const meta = { title: 'Orders/ConsentField' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { parameters: desktop, render: () => <Demo /> };
export const Mobile: Story = { parameters: mobile, render: () => <Demo /> };
export const Missing: Story = {
  render: () => <Demo error="Cochez la case pour envoyer la commande." />,
};
