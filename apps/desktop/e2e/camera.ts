/**
 * Chromium's fake camera plays a Y4M file. The file holds a real symbol, drawn at test time by the
 * zxing-wasm writer, so the app decodes it with its own reader: nothing is mocked. Chromium reads
 * the file again each time the app opens the camera, so one browser shows one symbol per scan.
 */
import { chromium, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { prepareZXingModule, writeBarcode, type WriteInputBarcodeFormat } from 'zxing-wasm/writer';

const WIDTH = 640;
const HEIGHT = 480;
const FRAMES = 5;
const LINEAR_HEIGHT = 200;

const require = createRequire(import.meta.url);

let prepared = false;
function prepareWriter() {
  if (prepared) return;
  const file = readFileSync(require.resolve('zxing-wasm/writer/zxing_writer.wasm'));
  prepareZXingModule({
    overrides: {
      wasmBinary: file.buffer.slice(
        file.byteOffset,
        file.byteOffset + file.byteLength,
      ) as ArrayBuffer,
    },
  });
  prepared = true;
}

export interface Symbol {
  format: WriteInputBarcodeFormat;
  text: string;
  /** `gs1`: the text is in the parenthesised form and FNC1 is encoded. */
  gs1?: boolean;
}

const LINEAR = new Set<WriteInputBarcodeFormat>(['EAN13', 'Code128']);

/** A grey Y4M video of the symbol, centred on white, scaled to whole pixels. */
async function video({ format, text, gs1 }: Symbol): Promise<Buffer> {
  prepareWriter();
  const made = await writeBarcode(text, {
    format,
    options: gs1 ? 'gs1' : '',
    scale: 1,
    addQuietZones: true,
  });
  if (made.error) throw new Error(`cannot draw ${format} ${text}: ${made.error}`);
  const { data, width, height } = made.symbol;
  const linear = LINEAR.has(format);
  const factor = Math.floor(
    Math.min((WIDTH * 0.9) / width, linear ? Infinity : (HEIGHT * 0.8) / height),
  );
  const drawnW = width * factor;
  const drawnH = linear ? LINEAR_HEIGHT : height * factor;
  const luma = Buffer.alloc(WIDTH * HEIGHT, 255);
  const left = Math.floor((WIDTH - drawnW) / 2);
  const top = Math.floor((HEIGHT - drawnH) / 2);
  for (let y = 0; y < drawnH; y++) {
    const row = linear ? Math.floor(height / 2) : Math.floor(y / factor);
    for (let x = 0; x < drawnW; x++) {
      luma[(top + y) * WIDTH + left + x] = data[row * width + Math.floor(x / factor)]!;
    }
  }
  const chroma = Buffer.alloc((WIDTH * HEIGHT) / 2, 128);
  const frame = Buffer.concat([Buffer.from('FRAME\n'), luma, chroma]);
  const header = `YUV4MPEG2 W${WIDTH} H${HEIGHT} F10:1 Ip A1:1 C420jpeg\n`;
  return Buffer.concat([Buffer.from(header), ...Array<Buffer>(FRAMES).fill(frame)]);
}

export interface CameraBrowser {
  browser: Browser;
  context: BrowserContext;
  page: Page;
  /** What the camera sees the next time the app opens it. */
  show(symbol: Symbol): Promise<void>;
}

/** A browser of its own for the running test: the video file is a launch argument. */
export async function launchWithCamera(viewport: {
  width: number;
  height: number;
}): Promise<CameraBrowser> {
  const info = test.info();
  const file = info.outputPath('camera.y4m');
  const show = async (symbol: Symbol) => writeFileSync(file, await video(symbol));
  await show({ format: 'QRCode', text: 'nothing-shown-yet' });
  const executablePath = process.env['PW_CHROMIUM_PATH'];
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=${file}`,
    ],
  });
  const context = await browser.newContext({
    baseURL: info.project.use.baseURL!,
    viewport,
    permissions: ['camera'],
  });
  return { browser, context, page: await context.newPage(), show };
}
