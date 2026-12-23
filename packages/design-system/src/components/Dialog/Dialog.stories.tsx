import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { DataTable } from '../DataTable/DataTable';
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

const TICKETS = [
  { no: '0148', hour: '10:42', total: '24,60 €' },
  { no: '0149', hour: '10:51', total: '8,20 €' },
  { no: '0150', hour: '11:03', total: '31,90 €' },
];
/** Click a row: the dialog grows out of it and shrinks back to it on close (Fermer, Escape, scrim). */
export const GrowsFromTableRow: Story = {
  args: { title: 'Ticket', info: true, children: null },
  render: function Render() {
    const [open, setOpen] = useState<{ no: string; origin: HTMLElement | null } | null>(null);
    return (
      <>
        <DataTable
          caption="Tickets du jour"
          columns={[
            { key: 'no', label: 'Ticket', fit: true },
            { key: 'hour', label: 'Heure', fit: true },
            { key: 'total', label: 'Total', num: true },
          ]}
          rows={TICKETS}
          rowLabel={(r) => `Ouvrir le ticket ${String(r.no)}`}
          // The row element is the origin of the animation.
          onRow={(r, row) => setOpen({ no: String(r.no), origin: row })}
        />
        {open && (
          <Dialog
            info
            title={`Ticket ${open.no}`}
            origin={open.origin ?? undefined}
            onCancel={() => setOpen(null)}
          >
            Détail du ticket.
          </Dialog>
        )}
      </>
    );
  },
};

/** `size="lg"`: a wide detail window that hosts a compact table without a sideways scroll. */
export const LargeWithCompactTable: Story = {
  args: {
    inline: true,
    size: 'lg',
    info: true,
    title: 'Détail de la livraison',
    children: (
      <DataTable
        caption="Lignes reçues"
        columns={[
          { key: 'no', label: 'Ticket' },
          { key: 'hour', label: 'Heure' },
          { key: 'total', label: 'Total', num: true },
        ]}
        rows={TICKETS}
      />
    ),
  },
};
