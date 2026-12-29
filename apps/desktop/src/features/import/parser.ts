import { MAX_CSV_BYTES } from '@kilo/core';
import {
  createParseCore,
  type FileSummary,
  type Mapping,
  type ParseRequest,
  type Target,
} from './parseCore';

export type { FileError, FileSummary, Mapping, Target } from './parseCore';

export interface Parser {
  read: (file: File, target: Target) => Promise<FileSummary>;
  build: <T>(file: FileSummary, target: Target, mapping: Mapping) => Promise<T[]>;
  drop: (id: string) => void;
  dispose: () => void;
}

const SPREADSHEET = /\.(xlsx|xlsm|xls|ods|numbers)$/i;

/** A zip (xlsx, ods) or an old Excel document, whatever its name says. */
const looksBinary = (b: Uint8Array): boolean =>
  (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03) || (b[0] === 0xd0 && b[1] === 0xcf);

function readBytes(file: File): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsArrayBuffer(file);
  });
}

type Send = (request: ParseRequest) => Promise<unknown>;

function inline(): { send: Send; dispose: () => void } {
  const handle = createParseCore();
  return {
    send: async (request) => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      return handle(request);
    },
    dispose: () => {},
  };
}

function inWorker(): { send: Send; dispose: () => void } {
  const worker = new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { ok: (v: unknown) => void; ko: (e: Error) => void }>();
  let seq = 0;
  worker.onmessage = (e: MessageEvent<{ seq: number; result?: unknown; failed?: boolean }>) => {
    const call = waiting.get(e.data.seq);
    waiting.delete(e.data.seq);
    if (e.data.failed) call?.ko(new Error('parse failed'));
    else call?.ok(e.data.result);
  };
  worker.onerror = () => {
    for (const call of waiting.values()) call.ko(new Error('parse worker failed'));
    waiting.clear();
  };
  return {
    send: (request) =>
      new Promise((ok, ko) => {
        waiting.set(++seq, { ok, ko });
        worker.postMessage({ seq, request });
      }),
    dispose: () => worker.terminate(),
  };
}

export function createParser(): Parser {
  let backend: ReturnType<typeof inline> | null = null;
  let ids = 0;
  const send: Send = (request) => {
    backend ??= typeof Worker === 'undefined' ? inline() : inWorker();
    return backend.send(request);
  };
  return {
    async read(file, target) {
      const id = `f${++ids}`;
      const refused = (error: FileSummary['error']): FileSummary => ({
        id,
        name: file.name,
        headers: [],
        rowCount: 0,
        samples: [],
        hiddenColumns: [],
        suggested: {},
        error,
      });
      if (SPREADSHEET.test(file.name)) return refused('spreadsheet');
      if (file.size > MAX_CSV_BYTES) return refused('file_too_large');
      const bytes = await readBytes(file);
      if (looksBinary(bytes)) return refused('spreadsheet');
      return (await send({ op: 'read', id, name: file.name, target, bytes })) as FileSummary;
    },
    async build<T>(file: FileSummary, target: Target, mapping: Mapping) {
      return (await send({ op: 'build', id: file.id, name: file.name, target, mapping })) as T[];
    },
    drop: (id) => void send({ op: 'drop', id }).catch(() => undefined),
    dispose: () => {
      backend?.dispose();
      backend = null;
    },
  };
}
