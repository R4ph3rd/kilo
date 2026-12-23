import type { Meta, StoryObj } from '@storybook/react';
import { FileField } from './FileField';

const meta = {
  title: 'Forms/FileField',
  component: FileField,
  tags: ['autodocs'],
  args: { label: 'Photo du produit', accept: 'image/*', onFiles: () => {}, hint: 'JPEG ou PNG.' },
} satisfies Meta<typeof FileField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Busy: Story = { args: { busy: true } };
export const Error: Story = { args: { error: "Ce fichier n'est pas une image." } };
export const Disabled: Story = { args: { disabled: true } };
