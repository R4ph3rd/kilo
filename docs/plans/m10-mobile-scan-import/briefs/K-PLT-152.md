# K-PLT-152 Barcode decoder dependency and mobile shells

- Owner: build-agent, sonnet, wave 1. Paths: root configs, `.github/`, `scripts/`, package manifests, lockfile. The human approved `zxing-wasm` (MIT) on 2026-12-29; no other new runtime dependency.

## Deliver

1. `zxing-wasm` added to `apps/desktop` (reader build only), exact version locked in the lockfile. `@types/emscripten` only if required by the install.
2. The WASM file is served from the app's own bundle, never from a CDN (the library's default). Provide the import recipe the frontend must use (Vite `?url` import and the library's locate-file override) and prove it: a production web build contains the `.wasm`, and a throwaway page in Chromium with the network blocked decodes a generated EAN-13 and a GS1-128 with FNC1 preserved. Remove the throwaway page.
3. Tauri and hosted CSP: check that WASM compilation is allowed. `wasm-unsafe-eval` only, never `unsafe-eval`. If the CSP lives outside your paths (`src-tauri`, `apps/server`), escalate with the exact line.
4. Android CAMERA and iOS `NSCameraUsageDescription` patches still in CI, with a French usage text covering supplier codes as well as pairing; the scripts' tests updated.
5. Report bundle size before and after, and which package subpath loads lazily.

## Acceptance

`pnpm install --frozen-lockfile`, `pnpm --filter @kilo/desktop build`, script tests, lint, typecheck.
