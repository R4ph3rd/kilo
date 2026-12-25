// Access to the store sources from plain Node scripts, through Vite (K-PLT-143 recipe).
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, createServer } from 'vite';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const storeRoot = resolve(repoRoot, 'apps/store');
const configFile = resolve(storeRoot, 'vite.config.ts');

/** Loads TypeScript modules of the store (paths relative to apps/store). */
export async function loadStoreModules(...paths) {
  const server = await createServer({
    root: storeRoot,
    configFile,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null },
    ssr: { noExternal: [/@kilo\//] },
  });
  try {
    const modules = [];
    for (const path of paths) modules.push(await server.ssrLoadModule(path));
    return modules;
  } finally {
    await server.close();
  }
}

/** Production build of the store into `outDir` (emptied first). */
export async function buildStore(outDir) {
  await build({
    root: storeRoot,
    configFile,
    logLevel: 'warn',
    build: { outDir, emptyOutDir: true },
  });
}
