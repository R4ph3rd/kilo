import { createParseCore, type ParseRequest } from './parseCore';

const handle = createParseCore();

self.onmessage = (e: MessageEvent<{ seq: number; request: ParseRequest }>) => {
  const { seq, request } = e.data;
  try {
    self.postMessage({ seq, result: handle(request) });
  } catch {
    self.postMessage({ seq, failed: true });
  }
};
