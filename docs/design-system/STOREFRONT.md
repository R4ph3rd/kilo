# Storefront guide (K-DSY-024)

How to build the customer shop (`apps/store`) with the design system. Rules: `RULES.md` section S. Components: `INDEX.md` section Storefront. Browse them in Storybook under `Storefront/` and `Layout/`; the full page is `Storefront/Home` (stories `Mobile` 375 px and `Desktop` 1280 px, light and dark through the toolbar).

## Responsive mechanism

Breakpoint tokens (`tokens.json` group `breakpoint`, TS export `breakpointTokens`): `bp-sm` 480, `bp-md` 768, `bp-lg` 1024, `bp-xl` 1280 px. CSS media queries cannot read custom properties, so `styles/storefront.css` holds the literal widths and `styles/storefront.test.ts` fails if they drift from the tokens. App code never sees them.

| Need | Use |
| --- | --- |
| Page column with gutters | `<Container gap={8}>` (max `size-content-w`, gutters 16, 24, 40 px by width) |
| Fluid grid of cards | `<Grid min="size-card-w" gap={4}>` (products), `<Grid min="size-offer-w" gap={4}>` (offers). As many columns as fit: 1 to 2 on a phone, up to 5 on 1920 |
| Two-column page (category list and products) | `<SidebarLayout aside={<CategoryNav layout="auto" .../>}>`: stacked on phones (chips above), list column from md |
| Swap a block by width | `<Show above="md">...</Show>`, `<Show below="md">...</Show>` (CSS only, no re-render, SSR-safe) |
| Components that adapt alone | `StoreHeader`, `CategoryNav`, `HeroBanner`, `CartDrawer`, `StoreFooter` |

New sizes (additive tokens): `size-card-w` 220, `size-offer-w` 300, `size-thumb` 72, `size-hero-h` 360, `size-drawer-w` 440, `size-sheet-h` 90dvh, `size-content-w` 1280, `size-aside-w` 240.

## Page composition (reference: `Storefront/Home`)

```tsx
<StoreHeader name=... search={<SearchField fullWidth />} cartCount={n} onCartClick={open} onMenuClick={...} />
<Container gap={8}>
  <HeroBanner slides={...} />
  <Grid min="size-offer-w" gap={4}><OfferCard .../></Grid>
  <SidebarLayout asideLabel="Catégories" aside={<CategoryNav label="Catégories" items={...} value={id} onChange={set} />}>
    <Grid min="size-card-w" gap={4}><ProductCard .../></Grid>   // chips on phones, list from md
  </SidebarLayout>
</Container>
<StoreFooter .../>
<CartDrawer open title="Votre panier" onClose={...} footer={<CartSummary .../>}><CartLine .../></CartDrawer>
```

## Home sections and narrow phones (K-DSY-025)

- « Nos rayons »: `<Grid min="size-card-w" gap={4}>` of `CategoryTile` (label, category illustration, `href`, optional `count`).
- Account: pass `accountLabel` to `StoreHeader`; it is icon-only below md so the store name is never truncated.
- `ProductCard` below 480px is horizontal (picture left, text right, button underneath) so a single-column list stays short. From 480px it is the vertical card with a 4:3 picture.
- Running text: `Text` (`variant` body or caption, `muted`, `as` p or span), never `<small className="body">`.
- Logo: `<StoreHeader logo={{ src, alt: '' }} />`; the header sizes it, the app adds no wrapper (K-DSY-041).
- `OfferCard ctaDisabled` for a basket that contains an out-of-stock product.

## Product page and phone compaction (K-DSY-026)

- `ProductDetail` (`media`, `children`, `aside?`, `footer?`): wrap in `Container`; two balanced columns from md (media column up to `size-detail-media-w`, sticky), stacked with the media first on phones. Story `Storefront/Product` (375 and 1280).
- `ProductCard` below 480px: picture uncropped (4:3, not zoomed), weight steps in one full-width row under the picture and text, so a weighed card is about 240px tall.
- `HeroBanner` below 480px: 2:1 picture, heading-size title, body-size lead, tighter padding, to stay within about 70% of an 812px screen.

## Weighed (vrac) products

`ProductCard` and `CartLine` take `weightOptions: {value: grams, label: '250 g'}[]` (the app builds the steps and the labels) and a `weight` in grams. The app computes the estimated total in integer micro-euros (price per kg in micro-euros times grams, divided by 1000, integer arithmetic) and passes `estimatedTotal` or `lineTotal` with `estimated`. The component shows « ≈ » and « Prix au poids réel ». The real price is the weighed one at pickup.

## Feedback (item 17)

Add to cart: set `feedback="Ajouté au panier"` and bump `feedbackKey` on the card or summary that was pressed. The `ActionFeedback` appears under the button and disappears after about 2,5 s. Blocking errors (server unreachable, product gone) are `Banner`s.

## Illustrations

`CategoryIllustration` (and the `ProductImage` fallback) draws nine original flat illustrations: `fruits`, `legumes`, `vrac-sucre`, `vrac-sale`, `epicerie`, `boissons`, `cremerie`, `hygiene`, `autre`. The app maps its catalogue categories onto these ids (unknown: `autre`). Palette from tokens, so both themes work.

## Out of scope here (decision for the orchestrator)

Product page, search results page, checkout and account screens are composed by the app from these components. A product detail layout can be requested later.

## Catchy landing (K-DSY-030)

Reference composition: `Storefront/Home` (stories `Mobile` 375 and `Desktop` 1280, light and dark). The hero is full-bleed: it sits under `StoreHeader` and outside `Container`; the rest of the page is a `Container gap={12}`.

```tsx
<StoreHeader name=... accountLabel="Se connecter" cartCount={n} ... />   // sticky, outline « Se connecter », « Panier »
<BrandHero
  headline={['Frais', 'Local', 'En vrac']}
  kicker={['Nouveau : commandez en ligne', 'Fruits et légumes de saison']}
  ctaLabel="Découvrir la boutique" ctaHref="#/produits"
  note="Sans compte. Retrait en magasin."
  stampWord="Miam"
  media={<PlateCluster plates={[{ src, alt, category }, ...]} />}
/>
<Container gap={12}>
  offers, favourites (ProductCard imageSrc), rayons (CategoryTile imageSrc),
  <SectionIntro headline=... lead=... />
  <StoryBlock media={<ProductImage src alt category fill />} headline=... stat={{ value: '70 %', label: 'de nos produits en vrac' }} />
  <StoryBlock side="right" ... />
</Container>
<StoreFooter ... />
```

- Photos first (R-S9): pass real product photos everywhere; the illustration is only the fallback. The stories use small neutral placeholder pictures generated locally (`src/storefront/photos/`, procedural renders, no third-party image). The app supplies the real photos.
- New tokens (additive): colours `hero`, `on-hero`, `hero-accent`, `hero-plate`; shadow `shadow-plate`; type `display-hero` (60px) and `display-hero-lg` (112px); sizes `size-plate-lg|md|sm`, `size-hero-media-h`, `size-story-media-h`, `size-ticker-h` (`TickerBand`, no longer on the home). The headline steps use the existing breakpoints in CSS: `display-hero` below lg, `display-hero-lg` from lg.
- Phone budget: the hero is about 78% of an 812px viewport and the CTA is visible without scrolling.
- Motion: plate float, stamp pop, photo shimmer and fade all stop under `prefers-reduced-motion`.
- Accessibility: the stamp word is decorative; the headline is the page h1.
- `StoreHeader`: « Se connecter » is now an outline (`secondary`) button from md.

## Site theme (K-DSY-039)

A shop picks a preset or its own colours, radius scale and fonts through `themeCss(theme)` (RULES section T):

```tsx
<style>{themeCss(THEME_PRESETS.primeur.theme)}</style>
```

