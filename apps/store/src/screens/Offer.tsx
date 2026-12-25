import { useState } from 'react';
import {
  ActionFeedback,
  Banner,
  Button,
  Container,
  EmptyState,
  Grid,
  OfferCard,
  Stack,
  Text,
} from '@kilo/design-system';
import { PageTitle } from '../components/PageTitle';
import { StoreProductCard } from '../components/StoreProductCard';
import { useStore } from '../components/context';
import { basketItemLabels, percentBadge, productNames, validity } from '../components/offers';
import { t } from '../i18n';
import { aiImageLabels } from '../i18n/labels';
import { href, navigate } from '../lib/route';

export function Offer({ id }: { id: string }) {
  const { storefront, cart, imageSrc } = useStore();
  const offer = storefront.offers.find((o) => o.id === id);
  const [feedback, setFeedback] = useState({ message: '', key: 0 });
  const storeName = storefront.store.name;

  if (!offer) {
    return (
      <Container gap={6}>
        <PageTitle title={t('page.notFound')} storeName={storeName} />
        <EmptyState
          icon="tag"
          title={t('offer.notFound')}
          action={
            <Button variant="secondary" onClick={() => navigate(href.home())}>
              {t('offer.goHome')}
            </Button>
          }
        >
          {t('offer.notFoundText')}
        </EmptyState>
      </Container>
    );
  }

  const common = {
    'data-testid': `offer-detail-${offer.id}`,
    title: offer.title,
    description: offer.description || undefined,
    validity: validity(offer),
    imageSrc: imageSrc(offer.imageId),
    imageGenerated: offer.imageGenerated,
    ...aiImageLabels,
  };
  const products = storefront.products.filter(
    (p) => offer.kind === 'percent' && offer.productIds.includes(p.id),
  );
  const line = cart.find('offer', offer.id);
  const soldOut =
    offer.kind === 'basket' &&
    offer.items.some((i) => {
      const p = storefront.products.find((x) => x.id === i.productId);
      return !p || p.availability === 'out';
    });

  return (
    <Container gap={6}>
      <PageTitle title={t('page.offer')} tabTitle={offer.title} storeName={storeName} />
      <Stack gap={4}>
        {offer.kind === 'basket' ? (
          <>
            <OfferCard
              {...common}
              items={basketItemLabels(offer)}
              price={offer.priceTtcMicros}
              originalPrice={offer.regularPriceTtcMicros}
              ctaLabel={soldOut ? t('offer.unavailable') : t('offer.add')}
              ctaDisabled={soldOut}
              onCta={() => {
                if (soldOut) return;
                cart.addOffer(offer.id, offer.title);
                setFeedback((f) => ({ message: t('offer.added'), key: f.key + 1 }));
              }}
            />
            <ActionFeedback message={feedback.message} triggerKey={feedback.key} />
            {soldOut && <Banner tone="warning" title={t('offer.outText')} />}
            {line && (
              <Text variant="caption" muted>
                {t('product.alreadyInCart')}
              </Text>
            )}
            <Text variant="caption" muted>
              {t('offer.priceNote')}
            </Text>
          </>
        ) : (
          <>
            <OfferCard
              {...common}
              items={productNames(offer.productIds, storefront.products)}
              badge={percentBadge(offer.percentBps)}
              ctaLabel={t('offer.cta.percent')}
              onCta={() => navigate(href.category('all'))}
            />
            <h2 className="title">{t('offer.products')}</h2>
            <Grid min="size-card-w" gap={4}>
              {products.map((p) => (
                <StoreProductCard key={p.id} product={p} />
              ))}
            </Grid>
          </>
        )}
      </Stack>
    </Container>
  );
}
