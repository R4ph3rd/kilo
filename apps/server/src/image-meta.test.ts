import { describe, expect, it } from 'vitest';
import { detectImage } from './image-meta';
import { bytes, tinyJpeg, tinyPng, tinyWebp } from './test-images';

describe('detectImage', () => {
  it('recognises PNG, JPEG and WebP by magic bytes and reads the size', () => {
    expect(detectImage(tinyPng(3, 2))).toEqual({ contentType: 'image/png', width: 3, height: 2 });
    expect(detectImage(tinyJpeg(40, 30))).toEqual({
      contentType: 'image/jpeg',
      width: 40,
      height: 30,
    });
    for (const kind of ['VP8X', 'VP8L', 'VP8 '] as const)
      expect(detectImage(tinyWebp(kind, 100, 50)), kind).toEqual({
        contentType: 'image/webp',
        width: 100,
        height: 50,
      });
  });

  it('keeps the type with a null size when the header is cut', () => {
    expect(detectImage(bytes(0xff, 0xd8, 0xff, 0xd9))).toEqual({
      contentType: 'image/jpeg',
      width: null,
      height: null,
    });
    expect(detectImage(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.width).toBeNull();
  });

  it('refuses anything else', () => {
    expect(detectImage(new TextEncoder().encode('GIF89a......'))).toBeUndefined();
    expect(
      detectImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')),
    ).toBeUndefined();
    expect(detectImage(new Uint8Array())).toBeUndefined();
    expect(
      detectImage(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45, 0, 0, 0, 0)),
    ).toBeUndefined();
  });
});
