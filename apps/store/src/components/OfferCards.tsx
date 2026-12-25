import type { StorefrontOfferView } from '@kilo/core';
import { OfferCard } from '@kilo/design-system';
import { t } from '../i18n';
import { aiImageLabels } from '../i18n/labels';
import { href, navigate } from '../lib/route';
import { useStore } from './context';
import { basketItemLabels, percentBadge, productNames, validity } from './offers';

/** Home card of an offer: a panier with its content and struck price, or a percent offer with its products. */
export function StoreOfferCard({ offer }: { offer: StorefrontOfferView }) {
  const { imageSrc, storefront } = useStore();
  const common = {
    'data-testid': `offer-card-${offer.id}`,
    title: offer.title,
    description: offer.description || undefined,
    validity: validity(offer),
    imageSrc: imageSrc(offer.imageId),
    imageGenerated: offer.imageGenerated,
    ...aiImageLabels,
    href: href.offer(offer.id),
    onCta: () => navigate(href.offer(offer.id)),
  };
  if (offer.kind === 'basket') {
    return (
      <OfferCard
        {...common}
        items={basketItemLabels(offer)}
        price={offer.priceTtcMicros}
        originalPrice={offer.regularPriceTtcMicros}
        ctaLabel={t('offer.cta.basket')}
      />
    );
  }
  return (
    <OfferCard
      {...common}
      items={productNames(offer.productIds, storefront.products)}
      badge={percentBadge(offer.percentBps)}
      ctaLabel={t('offer.cta.percent')}
    />
  );
}
