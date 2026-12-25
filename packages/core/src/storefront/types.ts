// Storefront (« Boutique en ligne », M8) domain types. Pure: no I/O, serialisable plain data.
// Money is integer micro-EUR, quantities integer grams (kg products) or milli-units (pieces).
import type { Id, IsoDate, ProductKind } from '../types/entities.js';

export const STOREFRONT_DESCRIPTION_MAX = 500;
export const STOREFRONT_TITLE_MAX = 80;
export const STOREFRONT_TEXT_MAX = 300;
export const STOREFRONT_PERCENT_MAX_BPS = 9000;
/** Store rounding step used for display promo prices when the store rule has none. */
export const STOREFRONT_DEFAULT_STEP_MICROS = 50_000;

/** Online settings of one product. The latest write per product wins (full replacement). */
export interface StorefrontProductSettings {
  productId: Id;
  published: boolean;
  /** At most 500 characters. */
  description?: string;
  /** Reference of an uploaded image (K-PLT-117). */
  imageId?: string;
  /**
   * Explicit removal marker (K-PLT-134): `true` only when the manager chose to remove the image.
   * A settings write with neither `imageId` nor this marker leaves the image unchanged.
   */
  imageRemoved?: boolean;
  featured?: boolean;
  /** Ascending order, lower first. */
  sortRank?: number;
}

export type StorefrontLinkKind = 'none' | 'category' | 'product' | 'offer';
export interface StorefrontLink {
  kind: StorefrontLinkKind;
  /** Category name, product id or offer id. Absent for kind `none`. */
  targetId?: string;
}

/** Promo banner. An edit or a removal is a new event with the same id (`removed: true`). */
export interface StorefrontBanner {
  id: Id;
  title: string;
  text: string;
  imageId?: string;
  link: StorefrontLink;
  /** UTC ISO 8601. The banner shows when startsAt <= now < endsAt. */
  startsAt: IsoDate;
  endsAt: IsoDate;
  active: boolean;
  /** Ascending display order. */
  order: number;
  removed?: boolean;
}

export interface BasketItem {
  productId: Id;
  /** Grams for kg products, milli-units for piece products. Positive integer. */
  quantity: number;
}

interface OfferBase {
  id: Id;
  title: string;
  description: string;
  imageId?: string;
  /** UTC ISO 8601. The offer is current when validFrom <= now < validTo. */
  validFrom: IsoDate;
  validTo: IsoDate;
  removed?: boolean;
}
/** « Panier »: fixed items for a fixed TTC price. */
export interface BasketOffer extends OfferBase {
  kind: 'basket';
  items: BasketItem[];
  priceTtcMicros: number;
}
/** Percentage off listed products, in bps in [1, 9000]. */
export interface PercentOffer extends OfferBase {
  kind: 'percent';
  productIds: Id[];
  percentBps: number;
}
export type StorefrontOffer = BasketOffer | PercentOffer;

/** Business info of the store (not personal data). */
export interface StorefrontPickup {
  storeName: string;
  address: string;
  phone: string;
  /** Free text, e.g. « Mar-Sam 9h-19h ». */
  hours: string;
  pickupInstructions: string;
}

// ---- generated images (K-PLT-139) ----

/** Which image to show for a product or an offer, and whether an AI generated it. */
export interface EffectiveImage {
  imageId: string;
  /** True when the image was generated: the shop must label it. */
  generated: boolean;
}

/**
 * One image generation (`product.image_generated`, `offer.image_generated`). Never holds an API
 * key: the payload guard refuses any other field.
 */
export interface GeneratedImage {
  /** Product id or offer id, according to the event type. */
  targetId: Id;
  /** Stored storefront image, as for an upload. */
  imageId: string;
  provider: string;
  model: string;
  /** SHA-256 hex of the exact prompt sent (`imagePromptHash`). */
  promptHash: string;
  /** SHA-256 hex of the canonical prompt input (`imageSourceHash`). */
  sourceHash: string;
}

/** Image generation settings (`storefront.ai_settings_set`). The API key is stored elsewhere. */
export interface AiImageSettings {
  enabled: boolean;
  provider: string;
  model: string;
  /** Images per day, 0 to 1000. */
  dailyCap: number;
}

// ---- server-side generation (K-PLT-140) ----

/**
 * Device id of the chain the server writes (`product.image_generated`, `offer.image_generated`,
 * `storefront.ai_settings_set`). Reserved: no device may pair or push with it.
 */
export const SERVER_DEVICE_ID = 'kilo-server';

export type AiImageTarget = 'product' | 'offer';

export type AiImageError =
  | 'ai_disabled'
  | 'no_key'
  | 'key_unreadable'
  | 'secret_unset'
  | 'unknown_provider'
  | 'daily_cap_reached'
  | 'not_found'
  | 'not_published'
  | 'has_personal_image'
  | 'auth'
  | 'model'
  | 'rate_limited'
  | 'provider_error'
  | 'rejected'
  | 'invalid_image'
  | 'internal';

/** A generation the server holds in memory: lost on restart. */
export interface AiImageJob {
  target: AiImageTarget;
  id: Id;
  state: 'queued' | 'running' | 'done' | 'failed';
  error?: AiImageError;
}

/** `GET /v1/stores/:storeId/ai-images`. The API key itself is never part of it. */
export interface AiImagesStatus {
  settings: AiImageSettings;
  providers: string[];
  /** False when the server has no `KILO_SECRET_KEY`: a key cannot be saved. */
  secretConfigured: boolean;
  keySaved: boolean;
  /** Generations counted today (Europe/Paris), against `settings.dailyCap`. */
  usedToday: number;
  stale: { productIds: Id[]; offerIds: Id[] };
  jobs: AiImageJob[];
}

/** Body of `POST /v1/stores/:storeId/ai-images/generate`. */
export type AiImageRequest = { target: AiImageTarget; id: Id } | { all: 'missing' };

/** Answer of the generate route (202). */
export interface AiImageRequestResult {
  queued: number;
  /** Targets left out because the daily cap would be exceeded. */
  skippedForCap: number;
}

// ---- public projection ----

export type Availability = 'in_stock' | 'low' | 'out';

export interface StorefrontCategory {
  /** The category name as set on the products. */
  id: string;
  name: string;
  /** Design-system illustration key: the lower-case ASCII slug of the name. */
  illustration: string;
}

export interface StorefrontProduct {
  id: Id;
  name: string;
  description: string;
  categoryId: string;
  unit: 'piece' | 'kg';
  /** TTC price per kg (kg products) or per piece (piece products). */
  priceTtcMicros: number;
  /** Display price only: the till does not apply offers yet (D7). */
  promo?: { priceTtcMicros: number; percentBps: number; offerId: Id };
  availability: Availability;
  imageId?: string;
  /** Present (true) only when `imageId` is an AI-generated image. */
  imageGenerated?: boolean;
  featured: boolean;
  sortRank: number | null;
}

export interface StorefrontBannerView {
  id: Id;
  title: string;
  text: string;
  imageId?: string;
  link: StorefrontLink;
  startsAt: IsoDate;
  endsAt: IsoDate;
  order: number;
}

export interface StorefrontBasketItemView {
  productId: Id;
  name: string;
  quantity: number;
  unit: 'piece' | 'kg';
}
interface OfferViewBase {
  id: Id;
  title: string;
  description: string;
  imageId?: string;
  /** Present (true) only when `imageId` is an AI-generated image. */
  imageGenerated?: boolean;
  validFrom: IsoDate;
  validTo: IsoDate;
}
export interface StorefrontBasketView extends OfferViewBase {
  kind: 'basket';
  items: StorefrontBasketItemView[];
  priceTtcMicros: number;
  /** Sum of the regular prices of the items (shows the saving). */
  regularPriceTtcMicros: number;
}
export interface StorefrontPercentView extends OfferViewBase {
  kind: 'percent';
  /** Published products of the offer. */
  productIds: Id[];
  percentBps: number;
}
export type StorefrontOfferView = StorefrontBasketView | StorefrontPercentView;

export interface Storefront {
  store: {
    name: string;
    address: string;
    phone: string;
    hours: string;
    pickupInfo: string;
  };
  categories: StorefrontCategory[];
  products: StorefrontProduct[];
  banners: StorefrontBannerView[];
  offers: StorefrontOfferView[];
  generatedAt: IsoDate;
}

/** A stamped last-write-wins record. Ordered by (at, eventId). */
export interface Stamped<T> {
  value: T;
  at: IsoDate;
  eventId: Id;
}

/**
 * Minimal, serialisable reducer state the server folds the event log into. Plain objects only
 * (JSON-safe) so it can be cached or persisted. Build with `emptyStorefrontSource()` and
 * `reduceStorefrontSource`.
 */
export interface StorefrontSource {
  products: Record<
    Id,
    {
      id: Id;
      name: string;
      category: string;
      saleUnit: 'kg' | 'piece';
      lowStockThreshold?: number;
      /** Product sheet fields used by the image prompt. */
      kind?: ProductKind;
      origin?: string;
    }
  >;
  /** Validated price snapshots per product, sorted by `at` (unit price per kg or piece). */
  prices: Record<Id, { at: IsoDate; unitPriceMicros: number }[]>;
  /** Pending halves of a price snapshot (proposal and validation may arrive in any order). */
  proposals: Record<Id, { productId: Id; unitPriceMicros: number }>;
  validations: Record<Id, { productId: Id; validFrom: IsoDate }>;
  /** Net stock per product (grams or milli-units). */
  stock: Record<Id, number>;
  /** Legacy `lowStock:<id>` settings. */
  lowStockSettings: Record<Id, number>;
  settings: { storeName: string | null; storeAddress: string | null };
  /** Store-level rounding step, latest write wins. */
  step: Stamped<number> | null;
  online: Record<Id, Stamped<StorefrontProductSettings>>;
  /** Product photos (`product.photo_set`), latest write per product wins. */
  photos: Record<Id, Stamped<string>>;
  /**
   * Image writes of the settings events (K-PLT-134): an id for a chosen image, null for an
   * explicit removal. Settings events that touch neither do not appear here.
   */
  settingsImages?: Record<Id, Stamped<string | null>>;
  banners: Record<Id, Stamped<StorefrontBanner>>;
  offers: Record<Id, Stamped<StorefrontOffer>>;
  pickup: Stamped<StorefrontPickup> | null;
  /** Latest generated image per product. Absent until the first one (K-PLT-139). */
  generatedImages?: Record<Id, Stamped<GeneratedImage>>;
  /** Latest generated image per offer. */
  generatedOfferImages?: Record<Id, Stamped<GeneratedImage>>;
  /** Image generation settings, latest write wins. */
  aiSettings?: Stamped<AiImageSettings>;
}
