import type { Meta, StoryObj } from '@storybook/react';
import carotte from '../../storefront/photos/carotte.webp';
import { Panel } from '../Panel/Panel';
import { CartLine } from './CartLine';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Storefront/CartLine',
  component: CartLine,
  tags: ['autodocs'],
} satisfies Meta<typeof CartLine>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Counted: Story = {
  args: {
    name: 'Carottes',
    imageSrc: carotte,
    category: 'legumes',
    unit: 'pièce',
    unitPrice: 1_250_000,
    quantity: 2,
    lineTotal: 2_500_000,
  },
};
export const Weighed: Story = {
  args: {
    name: 'Lentilles vertes du Puy',
    category: 'vrac-sale',
    unit: 'kg',
    unitPrice: 6_300_000,
    weightOptions: [
      { value: 250, label: '250 g' },
      { value: 500, label: '500 g' },
      { value: 1000, label: '1 kg' },
    ],
    weight: 500,
    estimated: true,
    lineTotal: 3_150_000,
  },
};
export const InAPanel: Story = {
  args: { name: 'x', lineTotal: 0 },
  render: () => (
    <Panel title="Panier">
      <CartLine
        name="Pommes Gala"
        category="fruits"
        quantity={1}
        unit="pièce"
        unitPrice={1_250_000}
        lineTotal={1_250_000}
      />
      <CartLine
        name="Carottes"
        category="legumes"
        quantity={3}
        unit="kg"
        unitPrice={2_100_000}
        lineTotal={6_300_000}
      />
    </Panel>
  ),
};

/** The lines of the demo cart: on a phone, on the cart page and in the drawer. */
const jar = {
  name: 'Miel de fleurs',
  category: 'epicerie' as const,
  unit: 'pièce' as const,
  unitPrice: 7_500_000,
  quantity: 2,
  lineTotal: 15_000_000,
  onQuantityChange: () => {},
  onRemove: () => {},
};
const loose = {
  name: 'Lentilles vertes du Puy',
  category: 'vrac-sale' as const,
  unit: 'kg' as const,
  unitPrice: 6_300_000,
  weightOptions: [
    { value: 500, label: '500 g' },
    { value: 1000, label: '1 kg' },
  ],
  weight: 1000,
  estimated: true,
  lineTotal: 6_300_000,
  onWeightChange: () => {},
  onRemove: () => {},
};
export const JarPhone: Story = { parameters: phone(), args: jar };
export const JarDesktop: Story = { parameters: desk(), args: jar };
export const JarDrawer: Story = { parameters: desk(392), args: jar };
export const JarPhotoPhone: Story = { parameters: phone(), args: { ...jar, imageSrc: carotte } };
export const JarPhotoDesktop: Story = { parameters: desk(), args: { ...jar, imageSrc: carotte } };
export const JarPhotoDrawer: Story = { parameters: desk(392), args: { ...jar, imageSrc: carotte } };
export const LoosePhone: Story = { parameters: phone(), args: loose };
export const LooseDesktop: Story = { parameters: desk(), args: loose };
export const LooseDrawer: Story = { parameters: desk(392), args: loose };
