import type { SiteTheme } from '@kilo/design-system/theme';
import { t } from '../i18n';
import type { SectionOptions, SectionType, SiteSection } from './catalogue';

export interface SiteConfig {
  /** Resolved theme (preset merged with the overrides). Empty: the Kilo look. */
  theme: SiteTheme;
  /** Path under `site/`. */
  logo?: string;
  sections: SiteSection[];
}

/** Option values used when a section does not set them: today's Kilo texts. */
export const SECTION_DEFAULTS: { [T in SectionType]: SectionOptions<T> } = {
  hero: {
    headline: [t('home.hero.line1'), t('home.hero.line2'), t('home.hero.line3')],
    kicker: [t('home.hero.kicker1'), t('home.hero.kicker2'), t('home.hero.kicker3')],
    ctaLabel: t('home.hero.cta'),
    note: t('home.hero.note'),
    stamp: t('home.hero.stamp'),
  },
  banners: { autoplaySeconds: 7 },
  offers: { title: t('home.offers') },
  categories: { title: t('home.categories') },
  featured: { title: t('home.featured') },
  text: { headline: t('home.intro.headline'), text: t('home.intro.lead') },
  hours: { title: t('footer.hours'), showAddress: true, showPickup: true },
  story: {
    bulkTitle: t('home.story.bulk.headline'),
    bulkText: t('home.story.bulk.text'),
    bulkStat: t('home.story.bulk.stat'),
    pickupTitle: t('home.story.pickup.headline'),
    pickupText: t('home.story.pickup.text'),
    pickupStat: t('home.story.pickup.stat'),
  },
  footer: {
    addressTitle: t('footer.address'),
    hoursTitle: t('footer.hours'),
    pickupTitle: t('footer.pickup'),
    showPickup: true,
  },
};

export function section<T extends SectionType>(
  type: T,
  id: string,
  visible = true,
): { id: string; type: T; visible: boolean } & SectionOptions<T> {
  return { id, type, visible, ...SECTION_DEFAULTS[type] };
}

/** The site without any configuration. `site/site.config.json` ships equal to it. */
export const DEFAULT_SITE: SiteConfig = {
  theme: {},
  sections: [
    section('hero', 'accueil'),
    section('banners', 'bannieres'),
    section('offers', 'offres'),
    section('featured', 'coups-de-coeur'),
    section('categories', 'rayons'),
    section('text', 'presentation'),
    section('hours', 'horaires', false),
    section('story', 'histoire'),
    section('footer', 'pied-de-page'),
  ] as SiteSection[],
};
