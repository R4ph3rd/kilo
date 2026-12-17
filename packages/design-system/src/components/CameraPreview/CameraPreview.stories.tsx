import type { Meta, StoryObj } from '@storybook/react';
import { CameraPreview } from './CameraPreview';

const meta = {
  title: 'Receiving/CameraPreview',
  component: CameraPreview,
  tags: ['autodocs'],
  args: { label: 'Aperçu de la caméra' },
} satisfies Meta<typeof CameraPreview>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = { args: { state: 'idle', label: 'Caméra en attente' } };
export const Error: Story = {
  args: { state: 'error', errorText: 'Accès à la caméra refusé : autorisez-la dans les réglages.' },
};
export const Narrow: Story = {
  args: { state: 'idle' },
  decorators: [
    (S) => (
      <div style={{ width: 320 }}>
        <S />
      </div>
    ),
  ],
};
