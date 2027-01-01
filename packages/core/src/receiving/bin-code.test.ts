import { describe, expect, it } from 'vitest';
import { binQrContent, isBinCode } from './bin-code.js';
import { decodeScan } from './decode.js';

describe('bin QR: print and scan agree', () => {
  it.each(['BAC-007', 'b1', 'A_2', 'x'.repeat(64)])('what is printed for %s scans back', (code) => {
    expect(isBinCode(code)).toBe(true);
    expect(decodeScan(binQrContent(code))).toMatchObject({
      kind: 'internal',
      binId: code,
      errors: [],
    });
  });

  it('prints the kilo:bin: form', () => {
    expect(binQrContent('BAC-007')).toBe('kilo:bin:BAC-007');
  });

  it.each(['KILO-BIN:BAC-007', ']Q3KILO-BIN:BAC-007', ']Q3kilo:bin:BAC-007'])('scans %s', (raw) => {
    expect(decodeScan(raw)).toMatchObject({ kind: 'internal', binId: 'BAC-007' });
  });

  it.each(['kilo:bin:', 'kilo:bin:a b', `kilo:bin:${'x'.repeat(65)}`, 'kilo:bin:kilo:bin:a'])(
    'rejects %s',
    (raw) => {
      const r = decodeScan(raw);
      expect(r.errors).toContain('bad_bin_id');
      expect(r.binId).toBeUndefined();
    },
  );
});
