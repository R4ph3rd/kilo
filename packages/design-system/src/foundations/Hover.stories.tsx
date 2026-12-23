import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { IconButton } from '../components/IconButton/IconButton';
import { Inline } from '../components/Inline/Inline';
import { ProductTile } from '../components/ProductTile/ProductTile';
import { SegmentedControl } from '../components/SegmentedControl/SegmentedControl';
import { Stack } from '../components/Stack/Stack';
import { Tabs } from '../components/Tabs/Tabs';
import { TextField } from '../components/TextField/TextField';

const meta = {
  title: 'Foundations/Survol',
  parameters: { layout: 'padded' },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Hover states (R-G7). Real hover works with a mouse (the rules sit under `@media (hover: hover)`
 * so a touch screen never keeps one). In this story the `is-hover` class forces the look so it
 * can be reviewed and snapshotted without a pointer.
 */
export const Survol: Story = {
  render: () => (
    <Stack gap={6}>
      <Inline gap={3}>
        <Button variant="primary">Primaire</Button>
        <Button variant="primary" className="is-hover">
          Primaire survolé
        </Button>
        <Button variant="secondary">Secondaire</Button>
        <Button variant="secondary" className="is-hover">
          Secondaire survolé
        </Button>
        <Button variant="ghost">Discret</Button>
        <Button variant="ghost" className="is-hover">
          Discret survolé
        </Button>
        <IconButton icon="settings" label="Réglages" className="is-hover" />
      </Inline>
      <Inline gap={3}>
        <Chip>Repos</Chip>
        <Chip className="is-hover">Survolé</Chip>
        <Chip selected>Sélectionné</Chip>
      </Inline>
      <Inline gap={3} align="start">
        <ProductTile name="Lentilles vertes" price={6_300_000} category="bulk" />
        <ProductTile
          name="Lentilles vertes"
          price={6_300_000}
          category="bulk"
          className="is-hover"
        />
        <ProductTile name="Lentilles vertes" price={6_300_000} category="bulk" selected />
      </Inline>
      <TextField label="Champ (survolez-le : la bordure se fonce)" defaultValue="Noix" />
      <SegmentedControl
        label="Mode"
        options={[
          { value: 'a', label: 'Montant libre' },
          { value: 'b', label: 'Catalogue' },
        ]}
      />
      <Tabs
        label="Zones"
        tabs={[
          { value: 'a', label: 'Zone dynamique' },
          { value: 'b', label: 'Épinglés' },
        ]}
      />
    </Stack>
  ),
};
