import type { StorefrontBannerView } from '@kilo/core';
import {
  Container,
  Grid,
  HeroBanner,
  ProductImage,
  Stack,
  type HeroSlide,
} from '@kilo/design-system';
import { PageTitle } from '../components/PageTitle';
import { StoreOfferCard } from '../components/OfferCards';
import { StoreProductCard } from '../components/StoreProductCard';
import { useStore } from '../components/context';
import { t } from '../i18n';
import { heroLabels } from '../i18n/labels';
import { href } from '../lib/route';

const TONES = ['blush', 'leaf', 'amber', 'lilac'] as const;

function slideOf(b: StorefrontBannerView, i: number, ctx: ReturnType<typeof useStore>): HeroSlide {
  const { link } = b;
  const target = link.targetId ?? '';
  const known = {
    category: ctx.storefront.categories.some((c) => c.id === target),
    product: ctx.storefront.products.some((p) => p.id === target),
    offer: ctx.storefront.offers.some((o) => o.id === target),
  };
  let ctaHref: string | undefined;
  let ctaLabel: string | undefined;
  if (link.kind === 'category' && known.category) {
    ctaHref = href.category(target);
    ctaLabel = t('hero.cta.category');
  } else if (link.kind === 'product' && known.product) {
    ctaHref = href.product(target);
    ctaLabel = t('hero.cta.product');
  } else if (link.kind === 'offer' && known.offer) {
    ctaHref = href.offer(target);
    ctaLabel = t('hero.cta.offer');
  }
  const category = link.kind === 'category' ? ctx.categoryOf(target) : 'autre';
  return {
    id: b.id,
    title: b.title,
    text: b.text || undefined,
    imageSrc: ctx.imageSrc(b.imageId),
    imageAlt: b.imageId ? b.title : undefined,
    category,
    tone: TONES[i % TONES.length],
    ctaHref,
    ctaLabel,
  };
}

export function Home() {
  const ctx = useStore();
  const { storefront } = ctx;
  const featured = storefront.products.filter((p) => p.featured);
  const slides = storefront.banners.map((b, i) => slideOf(b, i, ctx));
  return (
    <Container gap={8}>
      <PageTitle
        title={t('home.welcome', { name: storefront.store.name })}
        tabTitle={t('page.home')}
        storeName={storefront.store.name}
      />
      {slides.length > 0 && <HeroBanner slides={slides} autoplayMs={7000} labels={heroLabels} />}
      {storefront.offers.length > 0 && (
        <Stack gap={4}>
          <h2 className="title">{t('home.offers')}</h2>
          <Grid min="size-offer-w" gap={4}>
            {storefront.offers.map((o) => (
              <StoreOfferCard key={o.id} offer={o} />
            ))}
          </Grid>
        </Stack>
      )}
      {featured.length > 0 && (
        <Stack gap={4}>
          <h2 className="title">{t('home.featured')}</h2>
          <Grid min="size-card-w" gap={4}>
            {featured.map((p) => (
              <StoreProductCard key={p.id} product={p} />
            ))}
          </Grid>
        </Stack>
      )}
      {storefront.categories.length > 0 && (
        <Stack gap={4}>
          <h2 className="title">{t('home.categories')}</h2>
          <Grid min="size-card-w" gap={4}>
            {storefront.categories.map((c) => (
              <a
                key={c.id}
                href={href.category(c.id)}
                data-testid={`category-tile-${c.id}`}
                aria-label={c.name}
              >
                <Stack gap={2}>
                  <ProductImage alt="" category={ctx.categoryOf(c.id)} ratio="landscape" />
                  <strong className="heading">{c.name}</strong>
                </Stack>
              </a>
            ))}
          </Grid>
        </Stack>
      )}
    </Container>
  );
}
