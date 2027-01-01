import type { Meta, StoryObj } from '@storybook/react';
import { FileField } from './FileField';
import { desk } from '../../storefront/screenStates';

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

export const TillPhoto: Story = {
  parameters: desk(1094),
  args: {
    label: 'Photo',
    onFiles: () => {},
    hint: 'JPEG, PNG ou WebP. La photo est redimensionnée.',
    buttonLabel: 'Choisir une photo',
    dropLabel: 'ou déposez-la ici',
  },
};
