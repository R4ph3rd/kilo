// Detects the type of an uploaded image from its magic bytes (never from the declared type alone)
// and reads its pixel size when the header allows. No decoding, no dependency.
import type { ImageContentType } from './repository.js';

export const IMAGE_CONTENT_TYPES: readonly ImageContentType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

export interface ImageInfo {
  contentType: ImageContentType;
  width: number | null;
  height: number | null;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const startsWith = (b: Uint8Array, sig: number[], at = 0): boolean =>
  b.length >= at + sig.length && sig.every((v, i) => b[at + i] === v);
const ascii = (b: Uint8Array, at: number, len: number): string =>
  String.fromCharCode(...b.subarray(at, at + len));
const be16 = (b: Uint8Array, at: number): number => (b[at]! << 8) | b[at + 1]!;
const le16 = (b: Uint8Array, at: number): number => b[at]! | (b[at + 1]! << 8);
const le24 = (b: Uint8Array, at: number): number => le16(b, at) | (b[at + 2]! << 16);

const dims = (w: number, h: number): Pick<ImageInfo, 'width' | 'height'> =>
  w > 0 && h > 0 && w <= 65535 && h <= 65535
    ? { width: w, height: h }
    : { width: null, height: null };

function pngSize(b: Uint8Array): Pick<ImageInfo, 'width' | 'height'> {
  if (b.length < 24 || ascii(b, 12, 4) !== 'IHDR') return { width: null, height: null };
  const u32 = (at: number) =>
    ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  return dims(u32(16), u32(20));
}

function jpegSize(b: Uint8Array): Pick<ImageInfo, 'width' | 'height'> {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return { width: null, height: null };
    const marker = b[i + 1]!;
    if (marker === 0xff) {
      i++;
      continue;
    }
    // Start of frame, except DHT (C4), JPG (C8) and DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return dims(be16(b, i + 7), be16(b, i + 5));
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      i += 2;
      continue;
    }
    i += 2 + be16(b, i + 2);
  }
  return { width: null, height: null };
}

function webpSize(b: Uint8Array): Pick<ImageInfo, 'width' | 'height'> {
  const kind = ascii(b, 12, 4);
  if (kind === 'VP8 ' && b.length >= 30 && startsWith(b, [0x9d, 0x01, 0x2a], 23))
    return dims(le16(b, 26) & 0x3fff, le16(b, 28) & 0x3fff);
  if (kind === 'VP8L' && b.length >= 25 && b[20] === 0x2f) {
    const bits = (b[21]! | (b[22]! << 8) | (b[23]! << 16) | (b[24]! << 24)) >>> 0;
    return dims((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
  }
  if (kind === 'VP8X' && b.length >= 30) return dims(le24(b, 24) + 1, le24(b, 27) + 1);
  return { width: null, height: null };
}

/** The image type by magic bytes (JPEG, PNG, WebP), with its size when readable; else undefined. */
export function detectImage(b: Uint8Array): ImageInfo | undefined {
  if (startsWith(b, [0xff, 0xd8, 0xff])) return { contentType: 'image/jpeg', ...jpegSize(b) };
  if (startsWith(b, PNG_SIGNATURE)) return { contentType: 'image/png', ...pngSize(b) };
  if (b.length >= 16 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP')
    return { contentType: 'image/webp', ...webpSize(b) };
  return undefined;
}
