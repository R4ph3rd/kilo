import type { Meta, StoryObj } from '@storybook/react';
import { Stack } from '../Stack/Stack';
import { Text } from './Text';

const meta = { title: 'Foundations/Text', component: Text, tags: ['autodocs'] } satisfies Meta<
  typeof Text
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Body: Story = { args: { children: 'Retirez votre commande en magasin.' } };
export const All: Story = {
  args: { children: 'x' },
  render: () => (
    <Stack gap={2}>
      <Text>Texte courant, 16 px.</Text>
      <Text muted>Texte courant secondaire.</Text>
      <Text variant="caption">Légende, 14 px.</Text>
      <Text variant="caption" muted>
        Légende secondaire.
      </Text>
    </Stack>
  ),
};
