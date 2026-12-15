// Generates a 1024x1024 cream square with a "K" using only node built-ins.
// Usage: node scripts/make-icon.mjs <out.png>   then: pnpm --filter @kilo/desktop tauri icon <out.png>
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const size = 1024;
const cream = [0xf5, 0xef, 0xe0, 0xff];
const ink = [0x2b, 0x2a, 0x26, 0xff];
const px = Buffer.alloc(size * size * 4);
const inK = (x, y) => {
  const stem = x >= 300 && x < 420 && y >= 200 && y < 824;
  const t = (y - 512) / 312; // -1..1 across arms
  const armX = 420 + Math.abs(t) * 300;
  const arm = y >= 200 && y < 824 && x >= armX - 70 && x < armX + 70 && x > 420;
  return stem || arm;
};
for (let y = 0; y < size; y++)
  for (let x = 0; x < size; x++) px.set(inK(x, y) ? ink : cream, (y * size + x) * 4);

const raw = Buffer.alloc((size * 4 + 1) * size);
for (let y = 0; y < size; y++) {
  raw[y * (size * 4 + 1)] = 0;
  px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
}
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b) => {
  let c = 0xffffffff;
  for (const v of b) c = crcTable[(c ^ v) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(size, 0);
ihdr.writeUInt32BE(size, 4);
ihdr[8] = 8;
ihdr[9] = 6;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0)),
]);
writeFileSync(process.argv[2] ?? 'app-icon.png', png);
