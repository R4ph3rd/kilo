import type { Meta, StoryObj } from '@storybook/react';
import { SyncStatus } from './SyncStatus';

const meta = {
  title: 'Feedback/SyncStatus',
  component: SyncStatus,
  tags: ['autodocs'],
} satisfies Meta<typeof SyncStatus>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Synced: Story = { args: {} };
export const Syncing: Story = { args: { state: 'syncing' } };
export const Offline: Story = { args: { state: 'offline', pending: 7 } };
