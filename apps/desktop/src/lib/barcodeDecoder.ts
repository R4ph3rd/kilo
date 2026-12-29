/**
 * The one camera decoder (zxing-wasm, reader only). Import it with `import()` only: it pulls the
 * library and its WASM, both served from the app bundle, never from a CDN.
 */
import { prepareZXingModule, readBarcodes, type ReaderOptions } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) =>
      path.endsWith('.wasm') ? wasmUrl : prefix + path,
  },
});

export const ALL_FORMATS: NonNullable<ReaderOptions['formats']> = [
  'EAN13',
  'EAN8',
  'UPCA',
  'UPCE',
  'ITF14',
  'Code128',
  'DataMatrix',
  'QRCode',
];

/** Symbology identifiers that tell the core decoder the text is a GS1 element string. */
const GS1_PREFIXES = [']C1', ']d2', ']Q3'];

/**
 * First code of an image, as the text the core decoder expects: FNC1 separators stay GS, the GS1
 * symbology identifier is prefixed, UPC-E comes expanded to its GTIN. Null when nothing is read.
 */
export async function decodeImage(
  image: ImageData | Blob,
  formats: ReaderOptions['formats'] = ALL_FORMATS,
): Promise<string | null> {
  const results = await readBarcodes(image, {
    formats,
    textMode: 'Plain',
    maxNumberOfSymbols: 1,
  });
  const hit = results[0];
  if (!hit || hit.text === '') return null;
  return GS1_PREFIXES.includes(hit.symbologyIdentifier)
    ? hit.symbologyIdentifier + hit.text
    : hit.text;
}
