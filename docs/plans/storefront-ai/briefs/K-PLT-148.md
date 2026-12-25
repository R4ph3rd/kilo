# K-PLT-148 — store home cleanup on the new base

Owner: frontend-builder (apps/store/). Depends on K-DSY-040.

Human request, verbatim: « La bannière local vrac de saison c'est horrible. À virer. »

Acceptance:
1. Remove the `TickerBand` (« Vrac · Local · De saison ») from `apps/store/src/screens/Home.tsx`, and the `home.ticker.*` keys from `apps/store/src/i18n/fr.ts`. Leave the design-system component itself in place.
2. Apply any store-side change K-DSY-040 reported for the featured cards or the header cart button.
3. `pnpm --filter @kilo/store test`, typecheck, lint, and the store e2e pass; update specs that relied on the ticker.
4. Screenshots of the home at 390 px and 1280 px wide in demo mode, in the report.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-148: <summary>`.
