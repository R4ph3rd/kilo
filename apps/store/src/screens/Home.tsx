import type { StorefrontBannerView } from '@kilo/core';
import { useEffect } from 'react';
import { consumeFocusTurn } from '../components/PageTitle';
import {
  BrandHero,
  CategoryTile,
  Container,
  Grid,
  HeroBanner,
  PlateCluster,
  ProductImage,
  SectionIntro,
  Stack,
  StoryBlock,
  Text,
  TickerBand,
  type HeroSlide,
} from '@kilo/design-system';
import { StoreOfferCard } from '../components/OfferCards';
import { StoreProductCard } from '../components/StoreProductCard';
import { useStore } from '../components/context';
import { t } from '../i18n';
import { heroLabels } from '../i18n/labels';
import { demoPhotoAlt } from '../lib/demoPhotos';
import { bulkProducts, heroPlateProducts } from '../lib/landing';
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
    imageSrc: ctx.imageSrc(b.imageId, 'full'),
    imageAlt: b.imageId ? b.title : undefined,
    category,
    tone: TONES[i % TONES.length],
    ctaHref,
    ctaLabel,
  };
}

function scrollToStart(): void {
  const el = document.getElementById('home-start');
  if (!el) return;
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}

export function Home() {
  const ctx = useStore();
  const { storefront, imageSrc, categoryOf, categoryName, orderingOpen } = ctx;
  const { products, categories, offers } = storefront;
  const featured = products.filter((p) => p.featured);
  const slides = storefront.banners.map((b, i) => slideOf(b, i, ctx));

  // The hero headline is the page h1: like PageTitle, move focus there after a route change.
  useEffect(() => {
    if (!consumeFocusTurn()) return;
    const h1 = document.querySelector('h1');
    h1?.setAttribute('tabindex', '-1');
    h1?.focus();
  }, []);

  useEffect(() => {
    document.title = `${t('page.home')} · ${storefront.store.name || t('error.siteName')}`;
  }, [storefront.store.name]);

  // Photo first: featured products lead, any other product with a photo fills the cluster.
  const plates = heroPlateProducts(storefront).map((p) => ({
    src: imageSrc(p.imageId, 'full'),
    alt: demoPhotoAlt(p.imageId) ?? p.name,
    category: categoryOf(p.categoryId),
  }));
  // The bulk story only shows loose goods: without a photo of one, the tinted placeholder.
  const bulk = bulkProducts(storefront);
  const bulkStory = bulk.find((p) => p.imageId) ?? bulk[0];
  const freshStory = products.find((p) => p.imageId && !bulk.includes(p));
  const photoOfCategory = (id: string) => products.find((p) => p.categoryId === id && p.imageId);
  const story = (p: (typeof products)[number] | undefined, alt: string) => (
    <ProductImage
      src={imageSrc(p?.imageId, 'full')}
      alt={alt}
      fit="contain"
      categoryLabel={p ? categoryName(p.categoryId) : undefined}
      category={p ? categoryOf(p.categoryId) : 'autre'}
      fill
    />
  );

  return (
    <>
      <BrandHero
        headline={[t('home.hero.line1'), t('home.hero.line2'), t('home.hero.line3')]}
        kicker={[
          t(orderingOpen ? 'home.hero.kicker1.order' : 'home.hero.kicker1'),
          t(orderingOpen ? 'home.hero.kicker2.order' : 'home.hero.kicker2'),
          t('home.hero.kicker3'),
        ]}
        ctaLabel={t('home.hero.cta')}
        onCta={scrollToStart}
        note={t(orderingOpen ? 'home.hero.note.order' : 'home.hero.note')}
        stampWord={t('home.hero.stamp')}
        media={plates.length >= 2 ? <PlateCluster plates={plates} eager /> : undefined}
      />
      <TickerBand items={[t('home.ticker.1'), t('home.ticker.2'), t('home.ticker.3')]} />
      <Container gap={12}>
        <Stack gap={12} id="home-start">
          {slides.length > 0 && (
            <HeroBanner slides={slides} fit="contain" autoplayMs={7000} labels={heroLabels} />
          )}
          {offers.length > 0 && (
            <Stack gap={4}>
              <h2 className="title">{t('home.offers')}</h2>
              <Grid min="size-offer-w" gap={4}>
                {offers.map((o) => (
                  <StoreOfferCard key={o.id} offer={o} />
                ))}
              </Grid>
            </Stack>
          )}
        </Stack>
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
        {categories.length > 0 && (
          <Stack gap={4}>
            <h2 className="title">{t('home.categories')}</h2>
            <Grid min="size-card-w" gap={4}>
              {categories.map((c) => (
                <CategoryTile
                  key={c.id}
                  data-testid={`category-tile-${c.id}`}
                  label={c.name}
                  category={categoryOf(c.id)}
                  imageSrc={imageSrc(photoOfCategory(c.id)?.imageId)}
                  href={href.category(c.id)}
                  count={products.filter((p) => p.categoryId === c.id).length}
                />
              ))}
            </Grid>
          </Stack>
        )}
        <SectionIntro
          headline={t('home.intro.headline')}
          lead={t(orderingOpen ? 'home.intro.lead.order' : 'home.intro.lead')}
        />
        {bulk.length > 0 && (
          <StoryBlock
            media={story(bulkStory, t('home.story.alt.bulk'))}
            headline={t('home.story.bulk.headline')}
            stat={{
              value: String(bulk.length),
              label: t(bulk.length > 1 ? 'home.story.bulk.stat' : 'home.story.bulk.statOne'),
            }}
          >
            <Text>{t('home.story.bulk.text')}</Text>
          </StoryBlock>
        )}
        {products.length > 0 && (
          <StoryBlock
            side="right"
            media={story(freshStory, t('home.story.alt.fresh'))}
            headline={t(
              orderingOpen ? 'home.story.pickup.headline.order' : 'home.story.pickup.headline',
            )}
            stat={{ value: String(products.length), label: t('home.story.pickup.stat') }}
          >
            <Text>
              {t(orderingOpen ? 'home.story.pickup.text.order' : 'home.story.pickup.text')}
            </Text>
          </StoryBlock>
        )}
      </Container>
    </>
  );
}
