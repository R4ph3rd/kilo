import type { Meta, StoryObj } from '@storybook/react';
import { ReadyState } from './ReadyState';

const meta = {
  title: 'Setup/ReadyState',
  component: ReadyState,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    title: 'Tout est prêt',
    children: 'Votre magasin est installé sur cet ordinateur.',
    actionLabel: 'Ouvrir la caisse',
    onAction: () => {},
  },
} satisfies Meta<typeof ReadyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithDetails: Story = {
  args: { details: 'Sauvegarde chaque jour dans Documents, dossier Kilo/Sauvegardes.' },
};
export const Opening: Story = { args: { actionDisabled: true } };
