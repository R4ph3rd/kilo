import { categoryLabel, type StorefrontBannerView } from '@kilo/core';
import { Fragment, useEffect, type ReactNode } from 'react';
import {
  BrandHero,
  CategoryTile,
  Container,
  Grid,
  HeroBanner,
  KeyValueList,
  Panel,
  PlateCluster,
  ProductImage,
  SectionIntro,
  Stack,
  StoryBlock,
  Text,
  type HeroSlide,
} from '@kilo/design-system';
import { StoreOfferCard } from '../components/OfferCards';
import { PageTitle } from '../components/PageTitle';
import { StoreProductCard } from '../components/StoreProductCard';
import { useStore } from '../components/context';
import { t } from '../i18n';
import { heroLabels } from '../i18n/labels';
import { parseHours, splitAddress } from '../lib/footer';
import { personalImageId } from '../lib/images';
import { href } from '../lib/route';
import type { SectionOf, SiteSection } from '../site/catalogue';
import { siteAsset } from '../site/load';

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

function scrollToStart(): void {
  const el = document.getElementById('home-start');
  if (!el) return;
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}

function Hero({ section }: { section: SectionOf<'hero'> }) {
  const { storefront, imageSrc, categoryOf } = useStore();
  const { products } = storefront;
  // Photo first: featured products lead, any other product with a photo fills the cluster.
  // Personal photos only (decision P3): these slots cannot carry the AI label.
  const plateProducts = [
    ...products.filter((p) => p.featured && personalImageId(p)),
    ...products.filter(personalImageId),
  ]
    .filter((p, i, all) => all.findIndex((q) => q.imageId === p.imageId) === i)
    .slice(0, 3);
  const plates = section.images
    ? section.images.map((path) => ({ src: siteAsset(path), alt: '' }))
    : plateProducts.map((p) => ({
        src: imageSrc(p.imageId),
        alt: p.name,
        category: categoryOf(p.categoryId),
      }));
  return (
    <BrandHero
      headline={section.headline ?? []}
      kicker={section.kicker}
      ctaLabel={section.ctaLabel ?? ''}
      onCta={scrollToStart}
      note={section.note || undefined}
      stampWord={section.stamp || undefined}
      media={plates.length >= 2 ? <PlateCluster plates={plates} /> : undefined}
    />
  );
}

function Titled({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <Stack gap={4}>
      <h2 className="title">{title}</h2>
      {children}
    </Stack>
  );
}

function Stories({ section }: { section: SectionOf<'story'> }) {
  const { storefront, imageSrc, categoryOf } = useStore();
  const { products } = storefront;
  const withPhoto = products.filter(personalImageId);
  const bulk = products.filter((p) => p.unit === 'kg');
  const bulkPhoto = bulk.find(personalImageId) ?? withPhoto[0];
  const otherPhoto =
    withPhoto.find((p) => p.id !== bulkPhoto?.id && p.unit !== 'kg') ?? withPhoto[1];
  const media = (
    image: string | undefined,
    p: (typeof products)[number] | undefined,
    alt: string,
  ) => (
    <ProductImage
      src={image ? siteAsset(image) : imageSrc(personalImageId(p))}
      alt={alt}
      category={p ? categoryOf(p.categoryId) : 'autre'}
      fill
    />
  );
  return (
    <>
      {bulk.length > 0 && (
        <StoryBlock
          media={media(section.bulkImage, bulkPhoto, t('home.story.alt.bulk'))}
          headline={section.bulkTitle ?? ''}
          stat={{ value: String(bulk.length), label: section.bulkStat ?? '' }}
        >
          <Text>{section.bulkText}</Text>
        </StoryBlock>
      )}
      {products.length > 0 && (
        <StoryBlock
          side="right"
          media={media(section.pickupImage, otherPhoto, t('home.story.alt.fresh'))}
          headline={section.pickupTitle ?? ''}
          stat={{ value: String(products.length), label: section.pickupStat ?? '' }}
        >
          <Text>{section.pickupText}</Text>
        </StoryBlock>
      )}
    </>
  );
}

function Hours({ section }: { section: SectionOf<'hours'> }) {
  const { store } = useStore().storefront;
  const address = [
    ...splitAddress(store.address),
    ...(store.phone ? [t('footer.phone', { phone: store.phone })] : []),
  ];
  return (
    <Titled title={section.title}>
      <Panel>
        <Stack gap={3}>
          <KeyValueList
            items={parseHours(store.hours).map((h) => ({
              key: h.days,
              label: h.days,
              value: h.hours,
            }))}
          />
          {section.showAddress && address.map((line) => <Text key={line}>{line}</Text>)}
          {section.showPickup && store.pickupInfo && <Text>{store.pickupInfo}</Text>}
          {section.note && <Text>{section.note}</Text>}
        </Stack>
      </Panel>
    </Titled>
  );
}

/** One home section other than the hero and the footer. Null when the store has nothing for it. */
function Section({ section }: { section: SiteSection }) {
  const ctx = useStore();
  const { storefront, imageSrc, categoryOf } = ctx;
  const { products, categories, offers, banners } = storefront;
  switch (section.type) {
    case 'banners': {
      const slides = banners.slice(0, section.limit).map((b, i) => slideOf(b, i, ctx));
      return slides.length > 0 ? (
        <HeroBanner
          slides={slides}
          autoplayMs={(section.autoplaySeconds ?? 0) * 1000}
          labels={heroLabels}
        />
      ) : null;
    }
    case 'offers':
      return offers.length > 0 ? (
        <Titled title={section.title}>
          <Grid min="size-offer-w" gap={4}>
            {offers.slice(0, section.limit).map((o) => (
              <StoreOfferCard key={o.id} offer={o} />
            ))}
          </Grid>
        </Titled>
      ) : null;
    case 'featured': {
      const featured = products.filter((p) => p.featured).slice(0, section.limit);
      return featured.length > 0 ? (
        <Titled title={section.title}>
          <Grid min="size-card-w" gap={4}>
            {featured.map((p) => (
              <StoreProductCard key={p.id} product={p} />
            ))}
          </Grid>
        </Titled>
      ) : null;
    }
    case 'categories':
      return categories.length > 0 ? (
        <Titled title={section.title}>
          <Grid min="size-card-w" gap={4}>
            {categories.slice(0, section.limit).map((c) => (
              <CategoryTile
                key={c.id}
                data-testid={`category-tile-${c.id}`}
                label={categoryLabel(c.name)}
                category={categoryOf(c.id)}
                imageSrc={imageSrc(
                  products.find((p) => p.categoryId === c.id && personalImageId(p))?.imageId,
                )}
                href={href.category(c.id)}
                count={products.filter((p) => p.categoryId === c.id).length}
              />
            ))}
          </Grid>
        </Titled>
      ) : null;
    case 'text':
      return (
        <SectionIntro
          eyebrow={section.eyebrow || undefined}
          headline={section.headline ?? ''}
          lead={section.text || undefined}
        />
      );
    case 'hours':
      return <Hours section={section} />;
    case 'story':
      return <Stories section={section} />;
    default:
      return null;
  }
}

export function Home() {
  const { storefront, site } = useStore();
  const shown = site.sections.filter((s) => s.visible && s.type !== 'footer');
  const hasHero = shown.some((s) => s.type === 'hero');

  useEffect(() => {
    document.title = `${t('page.home')} · ${storefront.store.name || t('error.siteName')}`;
  }, [storefront.store.name]);

  // The hero is full bleed: the other sections are grouped in containers around it.
  const groups: (SectionOf<'hero'> | SiteSection[])[] = [];
  for (const s of shown) {
    const last = groups[groups.length - 1];
    if (s.type === 'hero') groups.push(s);
    else if (Array.isArray(last)) last.push(s);
    else groups.push([s]);
  }
  // The hero button scrolls to what follows it.
  const start = groups.findIndex((g) => !Array.isArray(g)) + 1;

  return (
    <>
      {!hasHero && (
        <Container gap={6}>
          <PageTitle
            title={storefront.store.name || t('error.siteName')}
            tabTitle={t('page.home')}
            storeName={storefront.store.name}
          />
        </Container>
      )}
      {groups.map((group, i) =>
        Array.isArray(group) ? (
          <Container key={i} gap={12}>
            <Stack gap={12} id={i === start ? 'home-start' : undefined}>
              {group.map((s) => (
                <Fragment key={s.id}>
                  <Section section={s} />
                </Fragment>
              ))}
            </Stack>
          </Container>
        ) : (
          <Hero key={group.id} section={group} />
        ),
      )}
    </>
  );
}
