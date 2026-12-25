import type { AccountOrder } from '../components/AccountOrdersList/AccountOrdersList';
import type { OrderDetailLine } from '../components/OrderDetail/OrderDetail';
import type { OrderSummaryLine } from '../components/OrderSummary/OrderSummary';
import type { PickupDayOption } from '../components/SlotPicker/SlotPicker';
import carotte from './photos/carotte.webp';
import pomme from './photos/pomme-rouge.webp';

export const desktop = { viewport: { defaultViewport: 'kiloDesktop' } };
export const mobile = { viewport: { defaultViewport: 'kiloMobile' } };

const times = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '14:30', '15:00'];

export const days: PickupDayOption[] = [
  'ven. 25/12',
  'sam. 26/12',
  'dim. 27/12',
  'lun. 28/12',
  'mar. 29/12',
  'mer. 30/12',
  'jeu. 31/12',
].map((label, d) => ({
  id: 'd' + d,
  label,
  disabled: d === 0 || d === 2,
  slots:
    d === 0 || d === 2
      ? []
      : times.map((t, i) => ({ id: `d${d}-${t}`, label: t, disabled: i < 2 || i === 6 })),
}));

export const summaryLines: OrderSummaryLine[] = [
  {
    id: 'a',
    name: 'Pommes Gala de la Ferme des Trois Chênes',
    imageSrc: pomme,
    category: 'fruits',
    quantity: '1 kg',
    estimated: true,
    total: 3_200_000,
  },
  {
    id: 'b',
    name: 'Carottes des sables',
    imageSrc: carotte,
    category: 'legumes',
    quantity: '500 g',
    estimated: true,
    total: 1_450_000,
  },
  {
    id: 'c',
    name: 'Savon de Marseille',
    category: 'hygiene',
    quantity: '2 pièces',
    total: 7_800_000,
  },
];

export const detailLines: OrderDetailLine[] = [
  {
    id: 'a',
    name: 'Lentilles vertes du Puy',
    quantity: '500 g à peser',
    estimated: true,
    total: 2_900_000,
  },
  { id: 'b', name: 'Jus de pomme 1 L', quantity: '2 pièces', total: 7_000_000 },
  { id: 'c', name: 'Fraises', quantity: '250 g à peser', estimated: true, total: 2_250_000 },
];

export const accountOrders: AccountOrder[] = [
  {
    id: '1',
    number: 'K-4821',
    placedAt: '25/12/2026',
    slot: 'mardi 29/12 à 10:30',
    total: 12_450_000,
    estimated: true,
    status: 'ready',
  },
  { id: '2', number: 'K-4790', placedAt: '18/12/2026', total: 8_300_000, status: 'collected' },
  { id: '3', number: 'K-4712', placedAt: '02/12/2026', total: 4_100_000, status: 'cancelled' },
];
