// Fake image provider for tests and local runs: no network, no key check beyond the script, and a
// deterministic PNG (same prompt, same bytes).
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { ProviderError, type GenerateImageInput, type ImageProvider } from './provider.js';

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  let crc = 0xffffffff;
  for (const b of body) crc = CRC[(crc ^ b) & 0xff]! ^ (crc >>> 8);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, body.length + 4);
  return out;
}

/** A valid 8x8 PNG of one colour taken from the hash of the text. */
export function fakePng(text: string): Uint8Array {
  const [r, g, b] = createHash('sha256').update(text).digest();
  const header = Buffer.from([0, 0, 0, 8, 0, 0, 0, 8, 8, 2, 0, 0, 0]);
  const row = Buffer.from([0, ...Array.from({ length: 8 }, () => [r!, g!, b!]).flat()]);
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', header),
      chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: 8 }, () => row)))),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
}

export interface FakeImageProvider extends ImageProvider {
  /** Every `generate` call, in order. */
  calls: GenerateImageInput[];
  /** Errors thrown by the next `generate` calls, first in first out. */
  failures: ProviderError[];
  /** When set, `testKey` accepts only this key and `generate` refuses any other. */
  validKey?: string;
}

export function fakeImageProvider(): FakeImageProvider {
  const check = (apiKey: string) => {
    if (self.validKey !== undefined && apiKey !== self.validKey)
      throw new ProviderError('auth', 401);
  };
  const self: FakeImageProvider = {
    id: 'fake',
    calls: [],
    failures: [],
    async generate(input) {
      self.calls.push(input);
      const failure = self.failures.shift();
      if (failure) throw failure;
      check(input.apiKey);
      return { bytes: fakePng(input.prompt), mimeType: 'image/png' };
    },
    async testKey({ apiKey }) {
      check(apiKey);
    },
  };
  return self;
}
