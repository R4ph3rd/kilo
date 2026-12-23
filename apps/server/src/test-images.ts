// Smallest valid image headers for tests (K-PLT-117).
export const bytes = (...n: number[]) => Uint8Array.from(n);
const u32be = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

export function tinyPng(w = 3, h = 2): Uint8Array {
  return bytes(
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...u32be(13),
    0x49,
    0x48,
    0x44,
    0x52,
    ...u32be(w),
    ...u32be(h),
    8,
    2,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  );
}
export function tinyJpeg(w = 40, h = 30): Uint8Array {
  return bytes(
    0xff,
    0xd8,
    0xff,
    0xe0,
    0x00,
    0x04,
    0x4a,
    0x46, // APP0, length 4 (2 payload bytes)
    0xff,
    0xc0,
    0x00,
    0x0b,
    8,
    (h >> 8) & 255,
    h & 255,
    (w >> 8) & 255,
    w & 255,
    1,
    1,
    0x11,
    0,
    0xff,
    0xd9,
  );
}
export function tinyWebp(kind: 'VP8X' | 'VP8L' | 'VP8 ' = 'VP8X', w = 100, h = 50): Uint8Array {
  const tag = [...kind].map((c) => c.charCodeAt(0));
  const head = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, ...tag, 0, 0, 0, 0];
  if (kind === 'VP8X') {
    const a = w - 1;
    const b = h - 1;
    return bytes(
      ...head,
      0,
      0,
      0,
      0,
      a & 255,
      (a >> 8) & 255,
      (a >> 16) & 255,
      b & 255,
      (b >> 8) & 255,
      (b >> 16) & 255,
    );
  }
  if (kind === 'VP8L') {
    const bits = ((h - 1) << 14) | (w - 1);
    return bytes(
      ...head,
      0x2f,
      bits & 255,
      (bits >> 8) & 255,
      (bits >> 16) & 255,
      (bits >>> 24) & 255,
    );
  }
  return bytes(...head, 0, 0, 0, 0x9d, 0x01, 0x2a, w & 255, w >> 8, h & 255, h >> 8);
}
