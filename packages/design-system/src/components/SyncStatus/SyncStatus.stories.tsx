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
export const Outdated: Story = { args: { state: 'outdated' } };
export const OutdatedWithPending: Story = { args: { state: 'outdated', pending: 12 } };
