/* global setTimeout, queueMicrotask */
// Runs the generated plugin/code.js against the fake API, as Figma would.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const codePath = resolve(import.meta.dirname, '../plugin/code.js');

export async function runPlugin(
  figma,
  { answer = true, domain = '', source = readFileSync(codePath, 'utf8'), uiFiles } = {},
) {
  new Function('figma', '__html__', 'setTimeout', '__uiFiles__', source)(
    figma,
    '<p></p>',
    setTimeout,
    uiFiles,
  );
  const original = figma.ui.postMessage;
  figma.ui.postMessage = (m) => {
    original(m);
    if (m.type === 'confirm')
      queueMicrotask(() => figma.ui.onmessage({ type: 'confirm', ok: answer }));
  };
  await figma.ui.onmessage({ type: 'build', domain });
  figma.ui.postMessage = original;
  return figma;
}
