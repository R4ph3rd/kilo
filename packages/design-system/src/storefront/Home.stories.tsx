import { useState } from 'react';
import { THEME_PRESETS, type ThemePresetId } from '../theme/presets';
import { themeCss } from '../theme/theme';
import type { Meta, StoryObj } from '@storybook/react';
import pommes from './photos/pommes.jpg';
import poires from './photos/poires.jpg';
import citrons from './photos/citrons.jpg';
import tomates from './photos/tomates.jpg';
import lentilles from './photos/lentilles.jpg';
import amandes from './photos/amandes.jpg';
import noix from './photos/noix.jpg';
import { BrandHero } from '../components/BrandHero/BrandHero';
import { PlateCluster } from '../components/PlateCluster/PlateCluster';
import { ProductImage } from '../components/ProductImage/ProductImage';
import { SectionIntro } from '../components/SectionIntro/SectionIntro';
import { StoryBlock } from '../components/StoryBlock/StoryBlock';
import { CartDrawer } from '../components/CartDrawer/CartDrawer';
import { CartLine } from '../components/CartLine/CartLine';
import { CartSummary } from '../components/CartSummary/CartSummary';
import { CategoryTile } from '../components/CategoryTile/CategoryTile';
import { CategoryNav } from '../components/CategoryNav/CategoryNav';
import { Container } from '../components/Container/Container';
import { Grid } from '../components/Grid/Grid';
import type { HeroSlide } from '../components/HeroBanner/HeroBanner';
import { OfferCard } from '../components/OfferCard/OfferCard';
import { ProductCard, type Availability } from '../components/ProductCard/ProductCard';
import { SearchField } from '../components/SearchField/SearchField';
import { Stack } from '../components/Stack/Stack';
import { SidebarLayout } from '../components/SidebarLayout/SidebarLayout';
import { StoreFooter } from '../components/StoreFooter/StoreFooter';
import { StoreHeader } from '../components/StoreHeader/StoreHeader';
import type { StoreCategory } from '../components/CategoryIllustration/CategoryIllustration';

const weights = [
  { value: 250, label: '250 g' },
  { value: 500, label: '500 g' },
  { value: 1000, label: '1 kg' },
];

interface Product {
  id: string;
  name: string;
  description: string;
  category: StoreCategory;
  price: number;
  promoPrice?: number;
  unit: 'kg' | 'pièce';
  stock: Availability;
  weighed?: boolean;
  image?: string;
}

const PRODUCTS: Product[] = [
  {
    id: 'pommes',
    image: pommes,
    name: 'Pommes Gala',
    description: 'Croquantes et sucrées, de saison.',
    category: 'fruits',
    price: 3_200_000,
    unit: 'kg',
    stock: 'ok',
  },
  {
    id: 'poires',
    image: poires,
    name: 'Poires Conférence',
    description: 'Fondantes, cueillies près de chez vous.',
    category: 'fruits',
    price: 3_900_000,
    promoPrice: 3_100_000,
    unit: 'kg',
    stock: 'ok',
  },
  {
    id: 'carottes',
    name: 'Carottes',
    description: 'Bottes de carottes fraîches.',
    category: 'legumes',
    price: 1_250_000,
    unit: 'pièce',
    stock: 'low',
  },
  {
    id: 'lentilles',
    image: lentilles,
    name: 'Lentilles vertes du Puy',
    description: 'En vrac, à la pesée.',
    category: 'vrac-sale',
    price: 6_300_000,
    unit: 'kg',
    stock: 'ok',
    weighed: true,
  },
  {
    id: 'amandes',
    image: amandes,
    name: 'Amandes entières',
    description: 'En vrac, à la pesée.',
    category: 'vrac-sale',
    price: 14_900_000,
    unit: 'kg',
    stock: 'ok',
    weighed: true,
  },
  {
    id: 'bonbons',
    name: 'Fraises tagada',
    description: 'Bonbons en vrac.',
    category: 'vrac-sucre',
    price: 12_500_000,
    unit: 'kg',
    stock: 'out',
    weighed: true,
  },
  {
    id: 'jus',
    name: 'Jus de pomme',
    description: 'Bouteille de 1 litre.',
    category: 'boissons',
    price: 3_450_000,
    unit: 'pièce',
    stock: 'ok',
  },
  {
    id: 'lait',
    name: 'Lait fermier',
    description: 'Bouteille en verre, 1 litre.',
    category: 'cremerie',
    price: 1_950_000,
    unit: 'pièce',
    stock: 'ok',
  },
];

const CATEGORIES = [
  { id: 'all', label: 'Tout', count: PRODUCTS.length },
  { id: 'fruits', label: 'Fruits', count: 2 },
  { id: 'legumes', label: 'Légumes', count: 1 },
  { id: 'vrac-sucre', label: 'Vrac sucré', count: 1 },
  { id: 'vrac-sale', label: 'Vrac salé et céréales', count: 2 },
  { id: 'boissons', label: 'Boissons', count: 1 },
  { id: 'cremerie', label: 'Crèmerie', count: 1 },
];

const RAYON_PHOTOS: Record<string, string> = {
  fruits: poires,
  legumes: tomates,
  'vrac-sale': amandes,
  'vrac-sucre': noix,
};

export const SLIDES: HeroSlide[] = [
  {
    id: 'saison',
    title: 'Les fruits de saison sont arrivés',
    text: 'Pommes, poires et clémentines, cueillies près de chez vous.',
    ctaLabel: 'Voir les fruits',
    category: 'fruits',
    tone: 'blush',
  },
  {
    id: 'vrac',
    title: '-20 % sur les fruits secs en vrac',
    text: "Amandes, noix et abricots, à la pesée, jusqu'au 15/01/2027.",
    ctaLabel: 'Découvrir',
    category: 'vrac-sale',
    tone: 'amber',
  },
  {
    id: 'panier',
    title: 'Le panier de la semaine',
    text: 'Légumes frais, prêt à retirer en magasin.',
    ctaLabel: 'Voir le panier',
    category: 'legumes',
    tone: 'leaf',
  },
];

function Home({ cartOpen = false }: { cartOpen?: boolean }) {
  const [category, setCategory] = useState('all');
  const [open, setOpen] = useState(cartOpen);
  const [qty, setQty] = useState<Record<string, number>>({ carottes: 2 });
  const [grams, setGrams] = useState<Record<string, number>>({ lentilles: 500 });
  const [added, setAdded] = useState<{ id: string; n: number } | null>(null);
  const shown = PRODUCTS.filter((p) => category === 'all' || p.category === category);
  const countedLines = PRODUCTS.filter((p) => !p.weighed && (qty[p.id] ?? 0) > 0);
  const weighedLines = PRODUCTS.filter((p) => p.weighed && qty[p.id]);
  const items = countedLines.reduce((n, p) => n + (qty[p.id] ?? 0), 0) + weighedLines.length;
  const unitOf = (p: Product) => p.promoPrice ?? p.price;
  const weighedTotal = (p: Product) => (unitOf(p) / 1000) * (grams[p.id] ?? 500);
  const subtotal =
    countedLines.reduce((s, p) => s + unitOf(p) * (qty[p.id] ?? 0), 0) +
    weighedLines.reduce((s, p) => s + weighedTotal(p), 0);
  const add = (p: Product) => {
    setQty({ ...qty, [p.id]: p.weighed ? 1 : (qty[p.id] ?? 0) + 1 });
    setAdded({ id: p.id, n: (added?.n ?? 0) + 1 });
  };
  return (
    <>
      <StoreHeader
        name="Vrac et Primeur"
        homeHref="#/"
        search={<SearchField placeholder="Rechercher un produit" fullWidth />}
        accountLabel="Se connecter"
        cartCount={items}
        onCartClick={() => setOpen(true)}
        onMenuClick={() => {}}
      />
      <BrandHero
        headline={['Frais', 'Local', 'En vrac']}
        kicker={['Nouveau : commandez en ligne', 'Fruits et légumes de saison']}
        ctaLabel="Découvrir la boutique"
        ctaHref="#/produits"
        note="Sans compte. Retrait en magasin."
        stampWord="Miam"
        media={
          <PlateCluster
            plates={[
              { src: pommes, alt: 'Pommes', category: 'fruits' },
              { src: citrons, alt: 'Citrons', category: 'fruits' },
              { src: lentilles, alt: 'Lentilles', category: 'vrac-sale' },
            ]}
          />
        }
      />
      <Container gap={12}>
        <section aria-labelledby="home-offers">
          <Stack gap={4}>
            <h2 className="heading" id="home-offers">
              Offres et paniers en cours
            </h2>
            <Grid min="size-offer-w" gap={4}>
              <OfferCard
                title="Panier de saison"
                category="legumes"
                validity="Jusqu'au 31/12/2026"
                items={['2 kg de pommes Gala', '1 kg de carottes', '500 g de lentilles']}
                price={12_000_000}
                originalPrice={15_000_000}
                ctaLabel="Ajouter le panier"
              />
              <OfferCard
                title="Fruits secs en vrac"
                category="vrac-sale"
                badge="−20 %"
                validity="Jusqu'au 15/01/2027"
                description="Amandes, noix et abricots secs, à la pesée."
                ctaLabel="Voir les produits"
              />
            </Grid>
          </Stack>
        </section>
        <section aria-labelledby="home-fav">
          <Stack gap={4}>
            <h2 className="heading" id="home-fav">
              Les favoris de la semaine
            </h2>
            <Grid min="size-card-w" gap={4}>
              {PRODUCTS.filter((p) => p.image)
                .slice(0, 4)
                .map((p) => (
                  <ProductCard
                    key={p.id}
                    name={p.name}
                    description={p.description}
                    category={p.category}
                    imageSrc={p.image}
                    price={p.price}
                    promoPrice={p.promoPrice}
                    unit={p.unit}
                    stock={p.stock}
                    quantity={p.weighed ? 0 : (qty[p.id] ?? 0)}
                    onAdd={() => add(p)}
                    onQuantityChange={(n) => setQty({ ...qty, [p.id]: n })}
                    weightOptions={p.weighed ? weights : undefined}
                    weight={grams[p.id] ?? 500}
                    onWeightChange={(g) => setGrams({ ...grams, [p.id]: g })}
                    estimatedTotal={p.weighed ? weighedTotal(p) : undefined}
                    inCart={p.weighed && !!qty[p.id]}
                    feedback={added?.id === p.id ? 'Ajouté au panier' : undefined}
                    feedbackKey={added?.n}
                  />
                ))}
            </Grid>
          </Stack>
        </section>
        <section aria-labelledby="home-rayons">
          <Stack gap={4}>
            <h2 className="heading" id="home-rayons">
              Nos rayons
            </h2>
            <Grid min="size-card-w" gap={4}>
              {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                <CategoryTile
                  key={c.id}
                  label={c.label}
                  category={c.id as StoreCategory}
                  imageSrc={RAYON_PHOTOS[c.id]}
                  href={'#/rayon/' + c.id}
                  count={c.count}
                />
              ))}
            </Grid>
          </Stack>
        </section>
        <SectionIntro
          headline="Quelle que soit votre semaine, on a de quoi la remplir"
          lead="Des fruits et légumes de saison, du vrac à la pesée et de la crèmerie fermière : commandez en ligne, retirez en magasin."
        />
        <StoryBlock
          media={
            <ProductImage
              src={lentilles}
              alt="Lentilles vertes en vrac"
              category="vrac-sale"
              fill
            />
          }
          headline="Le vrac, c'est moins d'emballages et plus de goût"
          stat={{ value: '70 %', label: 'de nos produits en vrac' }}
        >
          <p>
            Servez-vous la quantité exacte, repartez avec votre contenant. Le prix réel est celui de
            la pesée.
          </p>
        </StoryBlock>
        <StoryBlock
          side="right"
          media={<ProductImage src={pommes} alt="Pommes de saison" category="fruits" fill />}
          headline="Du primeur, cueilli près de chez vous"
          stat={{ value: '48 h', label: 'entre le champ et le rayon' }}
        >
          <p>
            Nos producteurs livrent plusieurs fois par semaine : de saison, mûrs, sans
            intermédiaire.
          </p>
        </StoryBlock>
        <SidebarLayout
          asideLabel="Catégories"
          aside={
            <CategoryNav
              label="Catégories"
              items={CATEGORIES}
              value={category}
              onChange={setCategory}
            />
          }
        >
          <Grid min="size-card-w" gap={4}>
            {shown.map((p) => (
              <ProductCard
                key={p.id}
                name={p.name}
                description={p.description}
                category={p.category}
                price={p.price}
                promoPrice={p.promoPrice}
                unit={p.unit}
                stock={p.stock}
                quantity={p.weighed ? 0 : (qty[p.id] ?? 0)}
                onAdd={() => add(p)}
                onQuantityChange={(n) => setQty({ ...qty, [p.id]: n })}
                weightOptions={p.weighed ? weights : undefined}
                weight={grams[p.id] ?? 500}
                onWeightChange={(g) => setGrams({ ...grams, [p.id]: g })}
                estimatedTotal={p.weighed ? weighedTotal(p) : undefined}
                inCart={p.weighed && !!qty[p.id]}
                feedback={added?.id === p.id ? 'Ajouté au panier' : undefined}
                feedbackKey={added?.n}
              />
            ))}
          </Grid>
        </SidebarLayout>
      </Container>
      <StoreFooter
        name="Vrac et Primeur"
        address={['12 rue des Halles', '75001 Paris']}
        hours={[
          { days: 'Lundi au samedi', hours: '8 h 30 - 19 h 30' },
          { days: 'Dimanche', hours: '9 h - 13 h' },
        ]}
        pickupInfo="Retirez votre commande en magasin, à la caisse."
        links={<a href="#/mentions">Mentions légales</a>}
      />
      <CartDrawer
        open={open}
        title="Votre panier"
        onClose={() => setOpen(false)}
        footer={
          <CartSummary
            itemsCount={items}
            subtotal={subtotal}
            estimated={weighedLines.length > 0}
            ctaLabel="Commander"
            note="Retrait en magasin, paiement sur place."
          />
        }
      >
        {countedLines.map((p) => (
          <CartLine
            key={p.id}
            name={p.name}
            category={p.category}
            unit={p.unit}
            unitPrice={unitOf(p)}
            quantity={qty[p.id]}
            lineTotal={unitOf(p) * (qty[p.id] ?? 0)}
            onQuantityChange={(n) => setQty({ ...qty, [p.id]: n })}
            onRemove={() => setQty({ ...qty, [p.id]: 0 })}
          />
        ))}
        {weighedLines.map((p) => (
          <CartLine
            key={p.id}
            name={p.name}
            category={p.category}
            unit={p.unit}
            unitPrice={unitOf(p)}
            weightOptions={weights}
            weight={grams[p.id] ?? 500}
            onWeightChange={(g) => setGrams({ ...grams, [p.id]: g })}
            estimated
            lineTotal={weighedTotal(p)}
            onRemove={() => setQty({ ...qty, [p.id]: 0 })}
          />
        ))}
      </CartDrawer>
    </>
  );
}

const meta = {
  title: 'Storefront/Home',
  component: Home,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Home>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Mobile: Story = { parameters: { viewport: { defaultViewport: 'kiloMobile' } } };
export const Desktop: Story = { parameters: { viewport: { defaultViewport: 'kiloDesktop' } } };
export const MobileCartOpen: Story = {
  args: { cartOpen: true },
  parameters: { viewport: { defaultViewport: 'kiloMobile' } },
};
export const DesktopCartOpen: Story = {
  args: { cartOpen: true },
  parameters: { viewport: { defaultViewport: 'kiloDesktop' } },
};

/** K-DSY-039: the storefront home under each theme preset (colours apply to the light theme). */
function ThemedHome({ preset }: { preset: ThemePresetId }) {
  return (
    <>
      <style>{themeCss(THEME_PRESETS[preset].theme)}</style>
      <Home />
    </>
  );
}

const themed = (preset: ThemePresetId): StoryObj => ({
  name: `Thème ${THEME_PRESETS[preset].label}`,
  render: () => <ThemedHome preset={preset} />,
  // Kept out of the docs page: each theme styles the whole document.
  tags: ['!autodocs'],
});

export const ThemeEpicerieVrac = themed('epicerie-vrac');
export const ThemePrimeur = themed('primeur');
export const ThemeBioNature = themed('bio-nature');
