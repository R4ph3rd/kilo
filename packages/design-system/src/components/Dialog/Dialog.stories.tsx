import type { Meta, StoryObj } from '@storybook/react';
import { ProgressBar } from '../ProgressBar/ProgressBar';
import { Dialog } from './Dialog';

const meta = {
  title: 'Feedback/Dialog',
  component: Dialog,
  tags: ['autodocs'],
} satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Inline: Story = {
  args: {
    inline: true,
    title: 'Vendre un produit en rupture ?',
    confirmLabel: 'Vendre',
    children: 'Le stock théorique de Tomates cœur de bœuf est à zéro. La vente sera enregistrée.',
  },
};
export const Danger: Story = {
  args: {
    inline: true,
    danger: true,
    title: 'Annuler le ticket ?',
    confirmLabel: 'Annuler le ticket',
    cancelLabel: 'Garder',
    children: 'Les lignes seront marquées annulées.',
  },
};

/** While the app saves: nothing can close the dialog, confirm is disabled too. */
export const CancelDisabled: Story = {
  args: {
    inline: true,
    title: 'Annuler le ticket ?',
    confirmLabel: 'Annuler le ticket',
    cancelDisabled: true,
    confirmDisabled: true,
    children: 'Enregistrement en cours.',
  },
};

export const Info: Story = {
  args: {
    inline: true,
    info: true,
    title: 'Pourquoi ce prix ?',
    children: 'Prix calculé à partir du coût moyen pondéré et du taux de marque cible.',
  },
};

export const Blocking: Story = {
  args: {
    inline: true,
    blocking: true,
    title: 'Chargement du jeu d’essai',
    children: <ProgressBar label="Produits et lots" value={45} showValue />,
  },
};

const LONG = Array.from({ length: 40 }, (_, i) => `Ligne ${i + 1} : Riz basmati 0,742 kg`);
/** Open the story: the page behind does not scroll, the body scrolls, Escape, scrim click and the cross close. */
export const LongContentScrolls: Story = {
  args: {
    info: true,
    title: 'Détail de la commande',
    children: (
      <ul>
        {LONG.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    ),
  },
};
