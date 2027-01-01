import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { Banner } from './Banner';
import { desk } from '../../storefront/screenStates';

const meta = {
  title: 'Feedback/Banner',
  component: Banner,
  tags: ['autodocs'],
} satisfies Meta<typeof Banner>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Warning: Story = {
  args: {
    tone: 'warning',
    title: 'Lentilles vertes : rupture théorique',
    children: 'Le stock enregistré est à zéro.',
    action: <Button variant="secondary">Vendre quand même</Button>,
  },
};
export const Danger: Story = {
  args: {
    tone: 'danger',
    title: 'Prix sous la marge plancher',
    children: 'Prix minimal : 5,70 €/kg.',
  },
};
export const Success: Story = {
  args: {
    tone: 'success',
    title: 'Réception enregistrée',
    children: '20 lots créés, 12 étiquettes en file.',
  },
};
export const Info: Story = { args: { tone: 'info', title: 'Saisissez 19,27 € sur le TPE' } };

/** Banners of the till screens: a text, with or without an action beside or under it. */
const notice = {
  tone: 'warning' as const,
  title: 'Ces étiquettes attendent un prix.',
  children: 'Validez le prix du produit : l’étiquette sera mise à jour.',
};
export const TillWithAction: Story = {
  parameters: desk(1128),
  args: { ...notice, action: <Button variant="secondary">Valider les prix</Button> },
};
export const TillActionBelow: Story = {
  parameters: desk(1128),
  args: {
    ...notice,
    children: (
      <>
        Cet appareil ne peut pas signer.
        <Button variant="secondary" block>
          Créer une nouvelle clé de signature
        </Button>
      </>
    ),
  },
};
export const TillSetup: Story = {
  parameters: desk(712),
  args: { ...notice, action: <Button variant="secondary">Configurer le magasin</Button> },
};
export const Installer: Story = {
  parameters: desk(1198),
  args: { ...notice, action: <Button variant="secondary">Réessayer</Button> },
};

/** The banners of the till, worded as on its screens. */
const setup = {
  tone: 'warning' as const,
  title: 'Renseignez votre magasin pour ouvrir la caisse.',
  children: 'Complétez l’adresse, le SIRET, le numéro de TVA et vérifiez les mentions du ticket.',
};
export const TillStoreSetup: Story = { parameters: desk(1094), args: setup };
export const TillExpiringLots: Story = {
  parameters: desk(1128),
  args: {
    tone: 'warning',
    title: '2 lot(s) à écouler : date limite dans 3 jours ou moins',
    children:
      'Bananes, lot BA-2605 : dépassée de 1 j · Barquette de fraises 250 g, lot FR-1306 : J-1',
  },
};
export const TillLabelsWaiting: Story = {
  parameters: desk(1128),
  args: {
    tone: 'warning',
    title: 'Ces étiquettes attendent un prix validé',
    children: 'Validez le prix du produit : l’étiquette sera débloquée aussitôt.',
    action: (
      <Button variant="secondary" iconEnd="chevron-right">
        Valider les prix
      </Button>
    ),
  },
};
export const InstallerFirstStart: Story = {
  parameters: desk(1198),
  args: { tone: 'info', title: 'Premier démarrage : créez le compte du gérant pour ouvrir Kilo.' },
};
