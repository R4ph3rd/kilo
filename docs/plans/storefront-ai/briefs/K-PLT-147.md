# K-PLT-147 — shadcn/ui runtime dependencies for the design system

Owner: build-agent (package manifests, lockfile). Human approval: decision 9 as amended in docs/plans/storefront-ai.md.

Acceptance:
1. Add to `packages/design-system/package.json` `dependencies` (latest stable compatible with React 18.3): `@radix-ui/react-slot`, `@radix-ui/react-dialog`, `class-variance-authority`, `clsx`. Nothing else: no Tailwind, no tailwind-merge, no lucide.
2. `pnpm install`, lockfile updated; then `pnpm install --frozen-lockfile` passes.
3. `pnpm --filter @kilo/design-system typecheck`, `pnpm --filter @kilo/design-system test`, `pnpm --filter @kilo/desktop typecheck` and `pnpm --filter @kilo/store typecheck` pass.
4. Report each package's resolved version, licence and the transitive packages added.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-147: <summary>`.
