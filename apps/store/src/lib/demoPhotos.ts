// Demo photos: the K-ANA-011 generated product photos (analytics/fixtures/product-photos).
// Files are loaded lazily by Vite, so only the photos the demo uses are emitted.
import manifest from '../../../../analytics/fixtures/product-photos/manifest.json';

const PREFIX = 'demo:';

interface Entry {
  key: string;
  file: string;
  thumb: string;
  alt: string;
}

const ENTRIES = new Map<string, Entry>((manifest.photos as Entry[]).map((p) => [p.key, p]));
// Literal list of the demo keys: Vite emits only the files the patterns match (a `**` glob would emit all 53).
const LOADERS = import.meta.glob(
  [
    '../../../../analytics/fixtures/product-photos/{pomme-rouge,poire,clementine,citron,carotte,courge,poireau,salade}.webp',
    '../../../../analytics/fixtures/product-photos/thumbs/{pomme-rouge,poire,clementine,citron,carotte,courge,poireau,salade}.webp',
  ],
  { query: '?url&no-inline', import: 'default' },
) as Record<string, () => Promise<string>>;
const loaderOf = (rel: string) =>
  LOADERS[`../../../../analytics/fixtures/product-photos/${rel}`] as
    (() => Promise<string>) | undefined;

/**
 * Manifest key of each demo product, offer and banner. Only fresh produce has a photo (transparent cut-outs of
 * K-ANA-012); grocery, bulk, dried fruit and sweets have none and show the tinted placeholder.
 * The analytics manifest is used rather than the 8 DS files: it has 53 cut-outs and a 400x300 thumb per photo.
 */
const PHOTO_OF: Record<string, string> = {
  'p-pommes': 'pomme-rouge',
  'p-poires': 'poire',
  'p-clementines': 'clementine',
  'p-citrons': 'citron',
  'p-carottes': 'carotte',
  'p-courges': 'courge',
  'p-poireaux': 'poireau',
  'p-salade': 'salade',
  'o-panier-legumes': 'carotte',
  'o-panier-gouter': 'pomme-rouge',
  'o-fruits': 'clementine',
  'b-saison': 'pomme-rouge',
  'b-panier': 'carotte',
};

/** The image id a demo product, offer or banner carries, or undefined when it has no photo. */
export function demoImageId(id: string): string | undefined {
  const key = PHOTO_OF[id];
  return key ? `${PREFIX}${key}` : undefined;
}

const urls = new Map<string, string>();

/** Loads the files of the photos the demo uses (400x300 thumb and 800x600 file). Call before showing the demo. */
export async function preloadDemoPhotos(): Promise<void> {
  const keys = new Set(Object.values(PHOTO_OF));
  await Promise.all(
    [...keys].flatMap((key) => {
      const e = ENTRIES.get(key);
      if (!e) return [];
      return [e.file, e.thumb].map(async (rel) => {
        const load = loaderOf(rel);
        if (load) urls.set(rel, await load());
      });
    }),
  );
}

/** Resolves a demo image id: the thumb for cards, tiles and cart lines, the full file for pages and the hero. */
export function demoPhotoSrc(
  imageId: string | undefined,
  size: 'thumb' | 'full' = 'thumb',
): string | undefined {
  if (!imageId?.startsWith(PREFIX)) return undefined;
  const e = ENTRIES.get(imageId.slice(PREFIX.length));
  return e ? urls.get(size === 'full' ? e.file : e.thumb) : undefined;
}

/** Alt text of a demo photo from the manifest. */
export function demoPhotoAlt(imageId: string | undefined): string | undefined {
  return imageId?.startsWith(PREFIX) ? ENTRIES.get(imageId.slice(PREFIX.length))?.alt : undefined;
}
