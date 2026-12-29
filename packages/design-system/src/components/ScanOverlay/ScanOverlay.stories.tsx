import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { ScanOverlay } from './ScanOverlay';

const at = (width: number) => ({
  viewport: {
    viewports: {
      phone: { name: `Phone ${width}`, styles: { width: `${width}px`, height: '740px' } },
    },
    defaultViewport: 'phone',
  },
});

const meta = {
  title: 'Receiving/ScanOverlay',
  component: ScanOverlay,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', ...at(390) },
  args: { onClose: () => {}, onManualEntry: () => {}, count: '3 lignes' },
} satisfies Meta<typeof ScanOverlay>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Searching: Story = { args: { onToggleTorch: () => {} } };
export const Recognised: Story = {
  args: {
    status: 'recognised',
    message: 'Ligne ajoutée',
    torchOn: true,
    onToggleTorch: () => {},
    lastResult: { title: 'Lentilles vertes', detail: '2 colis · lot L2411-07' },
  },
};
export const Unknown: Story = {
  parameters: at(360),
  args: {
    status: 'unknown',
    message: '3760123456789012345678901234567890',
    actions: (
      <>
        <Button variant="primary" icon="plus">
          Créer la fiche
        </Button>
        <Button variant="secondary" icon="search">
          Associer à un produit
        </Button>
      </>
    ),
  },
};
export const ErrorStatus: Story = {
  args: { status: 'error', message: 'Code illisible : rapprochez le colis ou saisissez le code.' },
};
export const CameraRefused: Story = {
  parameters: at(360),
  args: {
    status: 'error',
    cameraState: 'error',
    cameraError: 'Accès à la caméra refusé : autorisez-la dans les réglages.',
  },
};
