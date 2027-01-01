// Figma plugins cannot read files: a big screens set is shipped as UI documents of the plugin, each
// posting its chunk to the plugin code when it is shown.

export const chunkName = (i) => `screens-${i + 1}`;

export function chunkHtml(chunk, index) {
  // `<` is escaped so that no data can close the script element.
  const json = JSON.stringify(chunk).replace(/</g, '\\u003c');
  return [
    '<!doctype html>',
    '<meta charset="utf-8" />',
    '<script>',
    `  parent.postMessage({ pluginMessage: { type: 'chunk', index: ${index}, data: ${json} } }, '*');`,
    '</script>',
    '',
  ].join('\n');
}

/** The manifest `ui` entry: the single document, or the document and its chunks. */
export function manifestUi(files) {
  if (!files.length) return 'ui.html';
  return Object.fromEntries([['main', 'ui.html'], ...files.map((name) => [name, `${name}.html`])]);
}

/** Moves the chunks out of the data when they are too many to embed. */
export function externalize(screens) {
  if (screens.chunks.length < 2) return { screens, files: [] };
  const files = screens.chunks.map((chunk, i) => ({
    name: chunkName(i),
    content: chunkHtml(chunk, i),
  }));
  return { screens: { ...screens, chunks: [], files: files.map((f) => f.name) }, files };
}
