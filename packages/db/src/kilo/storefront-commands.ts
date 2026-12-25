// Storefront (« Boutique en ligne », M8) manager commands. Every write appends a `storefront.*`
// event; edits and removals are new events (invariants 1 and 10). Manager only (`settings`).
import {
  validateAiImageSettings,
  validateBanner,
  validateGeneratedImage,
  validateOffer,
  validatePickup,
  validateProductSettings,
  personalImageId,
  type AiImageSettings,
  type GeneratedImage,
  type BasketItem,
  type Id,
  type StorefrontBanner,
  type StorefrontLink,
  type StorefrontOffer,
  type StorefrontPickup,
  type StorefrontProductSettings,
} from '@kilo/core';
import { can } from '../users/roles.js';
import { KiloError } from './errors.js';
import type { PosDeps } from './pos-commands.js';
import type { KiloState } from './state.js';

function bad(msg: string): never {
  throw new KiloError('invalid_input', msg);
}

export interface SetProductOnlineInput {
  productId: Id;
  published: boolean;
  description?: string;
  /** Set only when the user picked an image. Leave both this and `imageRemoved` unset to keep it. */
  imageId?: string;
  /** `true` only after the explicit removal of the image (« Retirer l'image »). */
  imageRemoved?: boolean;
  featured?: boolean;
  sortRank?: number;
}

export interface SetProductPhotoInput {
  productId: Id;
  /** Image id returned by `POST /v1/storefront/images`. */
  imageId: string;
}

export interface SaveBannerInput {
  /** Omit to create; give an existing id to edit it. */
  id?: Id;
  title: string;
  text?: string;
  imageId?: string;
  link?: StorefrontLink;
  startsAt: string;
  endsAt: string;
  active?: boolean;
  order?: number;
}

export type SaveOfferInput = (
  | { kind: 'basket'; items: BasketItem[]; priceTtcMicros: number }
  | { kind: 'percent'; productIds: Id[]; percentBps: number }
) & {
  /** Omit to create; give an existing id to edit it. */
  id?: Id;
  title: string;
  description?: string;
  imageId?: string;
  validFrom: string;
  validTo: string;
};

/** Drops undefined and null optional fields so equal content compares equal and hashes stably. */
function clean<T extends object>(o: T): T {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== null),
  ) as T;
}

export function createStorefrontCommands(deps: PosDeps) {
  const { command, emit, makeId, actor } = deps;

  function needManager(s: KiloState): void {
    const role = deps.role(s);
    if (!role || !can(role, 'settings'))
      throw new KiloError('forbidden', `${role ?? 'unknown role'} cannot change the online store`);
  }
  function needPhoto(s: KiloState): void {
    const role = deps.role(s);
    if (!role || !can(role, 'product.photo'))
      throw new KiloError('forbidden', `${role ?? 'unknown role'} cannot set a product photo`);
  }
  function needProduct(s: KiloState, id: string): void {
    if (!s.products.has(id)) throw new KiloError('not_found', `product ${id}`);
  }
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  return {
    /**
     * Manager only. Appends `storefront.product_set`: the full online settings of a product
     * (publication, description of at most 500 characters, image, featured, rank). The latest
     * write wins; a write equal to the current settings is skipped.
     */
    saveProductOnline(input: SetProductOnlineInput): Promise<StorefrontProductSettings> {
      return command(async (s) => {
        needManager(s);
        const settings = clean<StorefrontProductSettings>({
          productId: input.productId,
          published: input.published,
          description: input.description,
          imageId: input.imageId,
          imageRemoved: input.imageRemoved === true ? true : undefined,
          featured: input.featured,
          sortRank: input.sortRank,
        });
        const problem = validateProductSettings(settings);
        if (problem) bad(problem);
        needProduct(s, settings.productId);
        const cur = s.storefront.online[settings.productId]?.value;
        // Skip only a write that changes nothing, image included: a chosen image or a removal
        // marker must still be written when the image shown differs.
        const shown = personalImageId(s.storefront, settings.productId);
        const imageSame = settings.imageRemoved
          ? shown === undefined
          : settings.imageId
            ? shown === settings.imageId
            : true;
        const curCmp =
          cur && !settings.imageId && !settings.imageRemoved
            ? clean({ ...cur, imageId: undefined, imageRemoved: undefined })
            : cur;
        if (cur && same(curCmp, settings) && imageSame) return cur;
        await emit([{ type: 'storefront.product_set', actor, payload: { settings } }]);
        return settings;
      });
    },

    /**
     * Manager or receiver (`product.photo`). Appends `product.photo_set`: the photo of a product.
     * It touches no other storefront setting: the online flag is unchanged and nothing is
     * published. The latest write wins, history stays in the log; an equal photo is skipped.
     */
    setProductPhoto(input: SetProductPhotoInput): Promise<{ productId: Id; imageId: string }> {
      return command(async (s) => {
        needPhoto(s);
        const imageId = typeof input.imageId === 'string' ? input.imageId.trim() : '';
        if (!imageId) bad('imageId: non-empty string');
        needProduct(s, input.productId);
        const photo = { productId: input.productId, imageId };
        if (personalImageId(s.storefront, photo.productId) === imageId) return photo;
        await emit([{ type: 'product.photo_set', actor, payload: photo }]);
        return photo;
      });
    },

    /** Manager only. Creates or edits a promo banner (`storefront.banner_set`). */
    saveBanner(input: SaveBannerInput): Promise<StorefrontBanner> {
      return command(async (s) => {
        needManager(s);
        const cur = input.id ? s.storefront.banners[input.id]?.value : undefined;
        if (input.id && !cur) throw new KiloError('not_found', `banner ${input.id}`);
        const link = clean(input.link ?? { kind: 'none' as const });
        const banner = clean<StorefrontBanner>({
          id: input.id ?? makeId(),
          title: typeof input.title === 'string' ? input.title.trim() : input.title,
          text: input.text ?? '',
          imageId: input.imageId,
          link,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          active: input.active ?? true,
          order: input.order ?? cur?.order ?? 0,
        });
        const problem = validateBanner(banner);
        if (problem) bad(problem);
        if (link.kind === 'product') needProduct(s, link.targetId!);
        else if (link.kind === 'category') {
          if (![...s.products.values()].some((p) => p.category === link.targetId))
            throw new KiloError('not_found', `category ${link.targetId}`);
        } else if (link.kind === 'offer') {
          const o = s.storefront.offers[link.targetId!]?.value;
          if (!o || o.removed) throw new KiloError('not_found', `offer ${link.targetId}`);
        }
        if (cur && !cur.removed && same(cur, banner)) return cur;
        await emit([{ type: 'storefront.banner_set', actor, payload: { banner } }]);
        return banner;
      });
    },

    /** Manager only. Retires a banner: a new event with `removed: true`, nothing is deleted. */
    retireBanner(id: Id): Promise<void> {
      return command(async (s) => {
        needManager(s);
        const cur = s.storefront.banners[id]?.value;
        if (!cur) throw new KiloError('not_found', `banner ${id}`);
        if (cur.removed) return;
        await emit([
          { type: 'storefront.banner_set', actor, payload: { banner: { ...cur, removed: true } } },
        ]);
      });
    },

    /**
     * Manager only. Creates or edits an offer (`storefront.offer_set`): a basket (items and a TTC
     * price) or a percentage off listed products (1 to 9000 bps). Products must exist.
     */
    saveOffer(input: SaveOfferInput): Promise<StorefrontOffer> {
      return command(async (s) => {
        needManager(s);
        const cur = input.id ? s.storefront.offers[input.id]?.value : undefined;
        if (input.id && !cur) throw new KiloError('not_found', `offer ${input.id}`);
        const base = {
          id: input.id ?? makeId(),
          title: typeof input.title === 'string' ? input.title.trim() : input.title,
          description: input.description ?? '',
          imageId: input.imageId,
          validFrom: input.validFrom,
          validTo: input.validTo,
        };
        const offer = clean<StorefrontOffer>(
          input.kind === 'basket'
            ? {
                ...base,
                kind: 'basket',
                items: input.items,
                priceTtcMicros: input.priceTtcMicros,
              }
            : {
                ...base,
                kind: 'percent',
                productIds: input.productIds,
                percentBps: input.percentBps,
              },
        );
        const problem = validateOffer(offer);
        if (problem) bad(problem);
        if (offer.kind === 'basket') for (const i of offer.items) needProduct(s, i.productId);
        else for (const id of offer.productIds) needProduct(s, id);
        if (cur && !cur.removed && same(cur, offer)) return cur;
        await emit([{ type: 'storefront.offer_set', actor, payload: { offer } }]);
        return offer;
      });
    },

    /** Manager only. Retires an offer: a new event with `removed: true`, nothing is deleted. */
    retireOffer(id: Id): Promise<void> {
      return command(async (s) => {
        needManager(s);
        const cur = s.storefront.offers[id]?.value;
        if (!cur) throw new KiloError('not_found', `offer ${id}`);
        if (cur.removed) return;
        await emit([
          { type: 'storefront.offer_set', actor, payload: { offer: { ...cur, removed: true } } },
        ]);
      });
    },

    /** Manager only. Saves the public business info of the store (`storefront.pickup_set`). */
    savePickupInfo(input: StorefrontPickup): Promise<StorefrontPickup> {
      return command(async (s) => {
        needManager(s);
        const pickup: StorefrontPickup = {
          storeName: typeof input.storeName === 'string' ? input.storeName.trim() : input.storeName,
          address: input.address,
          phone: input.phone,
          hours: input.hours,
          pickupInstructions: input.pickupInstructions,
        };
        const problem = validatePickup(pickup);
        if (problem) bad(problem);
        const cur = s.storefront.pickup?.value;
        if (cur && same(cur, pickup)) return cur;
        await emit([{ type: 'storefront.pickup_set', actor, payload: { pickup } }]);
        return pickup;
      });
    },

    /**
     * Manager only. Saves the image generation settings (`storefront.ai_settings_set`). The API
     * key is never accepted here: it goes to the server only (K-PLT-140).
     *
     * Server only since K-PLT-140: the server refuses a pushed event of this type, which would
     * block this device's sync. An app must call the server's `ai-images` routes instead.
     */
    saveAiImageSettings(input: AiImageSettings): Promise<AiImageSettings> {
      return command(async (s) => {
        needManager(s);
        // Named fields only: whatever else the caller passes never reaches the log.
        const settings: AiImageSettings = {
          enabled: input.enabled,
          provider: input.provider,
          model: input.model,
          dailyCap: input.dailyCap,
        };
        const problem = validateAiImageSettings(settings);
        if (problem) bad(problem);
        const cur = s.storefront.aiSettings?.value;
        if (cur && same(cur, settings)) return cur;
        await emit([{ type: 'storefront.ai_settings_set', actor, payload: settings }]);
        return settings;
      });
    },

    /**
     * Manager only. Records a generated image of a product or a basket offer
     * (`product.image_generated`, `offer.image_generated`). It never replaces a personal image
     * (see `effectiveImage`). Recording the current generation again is skipped.
     *
     * Server only since K-PLT-140: the server refuses a pushed event of this type, which would
     * block this device's sync. An app must call the server's `ai-images` routes instead.
     */
    recordGeneratedImage(
      target: 'product' | 'offer',
      input: GeneratedImage,
    ): Promise<GeneratedImage> {
      return command(async (s) => {
        needManager(s);
        const image: GeneratedImage = {
          targetId: input.targetId,
          imageId: input.imageId,
          provider: input.provider,
          model: input.model,
          promptHash: input.promptHash,
          sourceHash: input.sourceHash,
        };
        const problem = validateGeneratedImage(image);
        if (problem) bad(problem);
        let map = s.storefront.generatedImages;
        if (target === 'product') needProduct(s, image.targetId);
        else {
          const offer = s.storefront.offers[image.targetId]?.value;
          if (!offer || offer.removed || offer.kind !== 'basket')
            throw new KiloError('not_found', `basket offer ${image.targetId}`);
          map = s.storefront.generatedOfferImages;
        }
        const cur = map?.[image.targetId]?.value;
        if (cur && same(cur, image)) return cur;
        await emit([
          {
            type: target === 'product' ? 'product.image_generated' : 'offer.image_generated',
            actor,
            payload: image,
          },
        ]);
        return image;
      });
    },
  };
}
