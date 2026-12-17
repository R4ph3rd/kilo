import type { Meta, StoryObj } from '@storybook/react';
import { DateTimeField } from '../components/DateTimeField/DateTimeField';
import { FileField } from '../components/FileField/FileField';
import { Stack } from '../components/Stack/Stack';
import { TextArea } from '../components/TextArea/TextArea';

const meta = {
  title: 'Forms/Back office fields',
  parameters: { layout: 'padded' },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const OfferForm: Story = {
  render: () => (
    <Stack gap={4}>
      <TextArea
        label="Description en boutique"
        maxLength={500}
        defaultValue="Lentilles vertes du Puy, en vrac."
        hint="Visible par les clients."
      />
      <TextArea label="Retrait" error="Le texte est obligatoire." required />
      <FileField label="Photo" accept="image/*" onFiles={() => {}} hint="JPEG ou PNG." />
      <FileField label="Photo (envoi)" busy onFiles={() => {}} />
      <DateTimeField label="Début de l'offre" value="2026-12-31T08:30" onChange={() => {}} />
    </Stack>
  ),
};
