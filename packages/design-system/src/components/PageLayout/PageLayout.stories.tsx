import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { Grid } from '../Grid/Grid';
import { Inline } from '../Inline/Inline';
import { Panel } from '../Panel/Panel';
import { ProductTile } from '../ProductTile/ProductTile';
import { ReceptionLineCard } from '../ReceptionLineCard/ReceptionLineCard';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import { Select } from '../Select/Select';
import { SideNav, type SideNavItem } from '../SideNav/SideNav';
import { Stack } from '../Stack/Stack';
import { StepIndicator } from '../StepIndicator/StepIndicator';
import { TextField } from '../TextField/TextField';
import { TicketPanel } from '../TicketPanel/TicketPanel';
import { TopBar } from '../TopBar/TopBar';
import { PageLayout } from './PageLayout';

const meta = {
  title: 'Layout/PageLayout',
  component: PageLayout,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof PageLayout>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Till: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <PageLayout
      nav={<SideNav />}
      top={<TopBar title="Caisse" store="Épicerie du Marché" user="Camille" />}
      aside={
        <TicketPanel
          number="0148"
          lines={[
            {
              id: 'l1',
              name: 'Lentilles vertes',
              detail: '0,742 kg × 6,30 €/kg',
              total: 4_670_000,
            },
          ]}
        />
      }
    >
      <Panel title="Zone épinglée" tone="sunken">
        <Inline gap={3}>
          <ProductTile name="Flocons d’avoine" price={3_100_000} category="dry" pinned />
          <ProductTile name="Lentilles vertes" price={6_300_000} category="bulk" reason="top" />
        </Inline>
      </Panel>
    </PageLayout>
  ),
};

/** The longest till nav (manager), with already translated labels as the app passes them. */
const managerNav: SideNavItem[] = [
  { id: 'sale', label: 'Vente', icon: 'grid' },
  { id: 'reception', label: 'Réception', icon: 'truck' },
  { id: 'stock', label: 'Stock', icon: 'box' },
  { id: 'prices', label: 'Prix', icon: 'tag' },
  { id: 'labels', label: 'Étiquettes', icon: 'printer' },
  { id: 'register', label: 'Registre', icon: 'list' },
  { id: 'returns', label: 'Retours', icon: 'return' },
  { id: 'closing', label: 'Clôture Z', icon: 'lock' },
  { id: 'compliance', label: 'Conformité', icon: 'file-text' },
  { id: 'management', label: 'Gestion', icon: 'chart' },
  { id: 'settings', label: 'Réglages', icon: 'settings' },
];
const thirtyLines = Array.from({ length: 30 }, (_, i) => ({
  id: `l${i}`,
  name: `Lentilles vertes ${i + 1}`,
  compact: true,
  quantity: '0,742 kg',
  total: 4_670_000,
}));

function FullTill() {
  return (
    <PageLayout
      nav={<SideNav items={managerNav} badges={{ prices: 3 }} />}
      top={<TopBar title="Vente" store="Épicerie du Marché" user="Camille" sync="offline" />}
      aside={
        <Stack>
          <TicketPanel number="0148" lines={thirtyLines} onRemove={() => {}} />
        </Stack>
      }
    >
      <Panel title="Zone épinglée" tone="sunken">
        <Grid min="size-tile-w" gap={3}>
          {Array.from({ length: 18 }, (_, i) => (
            <ProductTile key={i} name={`Produit ${i + 1}`} price={3_100_000} category="bulk" />
          ))}
        </Grid>
      </Panel>
    </PageLayout>
  );
}
const at = (width: number, height: number): Story => ({
  parameters: {
    viewport: {
      viewports: {
        till: {
          name: `Till ${width}x${height}`,
          styles: { width: `${width}px`, height: `${height}px` },
        },
      },
      defaultViewport: 'till',
    },
  },
  render: () => <FullTill />,
});
/** Full till at 1024 x 768: nav, top bar and ticket footer all visible; only the centre and the lines scroll. */
export const Till1024x768: Story = at(1024, 768);
export const Till1280x800: Story = at(1280, 800);

function PhoneReceiving({ single }: { single?: boolean }) {
  return (
    <PageLayout
      nav={<SideNav items={single ? managerNav.slice(1, 2) : managerNav} active="reception" />}
      top={
        <TopBar
          title="Réception"
          store="Épicerie du Marché de la Halle"
          user="Camille Durand-Lefèvre"
          sync="offline"
          pending={12}
        >
          <Button variant="ghost" icon="log-out">
            Se déconnecter
          </Button>
        </TopBar>
      }
    >
      <StepIndicator steps={['Scanner les colis', 'Vérifier les lignes', 'Valider']} current={1} />
      <Grid min="size-ticket-w" gap={4}>
        <TextField label="Numéro du bon de livraison" defaultValue="BL-2026-000481" />
        <Select
          label="Fournisseur"
          options={['Coopérative des producteurs biologiques de l’Ouest']}
        />
        <SegmentedControl
          label="Type de produit"
          options={[
            { value: 'packaged', label: 'Produit emballé' },
            { value: 'produce', label: 'Fruits et légumes' },
            { value: 'bulk', label: 'Vrac' },
          ]}
        />
      </Grid>
      <Inline align="end" gap={4}>
        <TextField label="Date de livraison" type="date" />
        <Button variant="primary" size="lg" icon="truck">
          Ouvrir la réception
        </Button>
      </Inline>
      <ReceptionLineCard
        product="Lentilles vertes"
        packaging="Sac de 10 kg · Biovrac Ouest"
        packs={2}
        quantity="20 kg"
        lot="L2411-07"
        dlc="30/11/2027"
        origin="France"
        priceMicros={38_000_000}
        onEdit={() => {}}
      />
      <Inline justify="end">
        <Button variant="pay" size="xl" icon="check">
          Valider la réception
        </Button>
      </Inline>
    </PageLayout>
  );
}
const phone = (width: number, single?: boolean): Story => ({
  parameters: at(width, 740).parameters,
  render: () => <PhoneReceiving single={single} />,
});
export const Phone360: Story = phone(360);
export const Phone390: Story = phone(390);
/** A paired phone with one section only: no bottom bar. */
export const Phone390SingleSection: Story = phone(390, true);
