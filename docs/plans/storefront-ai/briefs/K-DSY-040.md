# K-DSY-040 — shadcn/ui base layer, store card spacing, cart icon centring

Owner: design-system-agent (packages/design-system/, docs/design-system/). Depends on K-PLT-147 (Radix, cva and clsx are installed).

Human request, verbatim: « Les cards coup de coeur ont un problème de spacing. Réutilise des composants shadcn ui autant que possible (et ajoute le css pour styler avec notre design system par dessus) pour réutiliser leurs logics et comps de base. Dans le bouton panier vide l'icône est pas centrée. »

Read first: the « shadcn/ui base layer » section and the skill rule in docs/plans/storefront-ai.md.

Acceptance:
1. Diagnose before changing anything. Run the store (`pnpm --filter @kilo/store build`, then serve it in demo mode as the Pages build does: see scripts/build-pages.mjs and scripts/pages/pages-boot.js). Take Playwright screenshots of the home at 390 px and 1280 px, showing « Nos coups de cœur » and the header cart button with an empty cart. Describe the spacing defect and the off-centre icon with the CSS cause.
2. Base layer in `packages/design-system/src/ui/`: Card (Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter), Button (with `asChild` through Radix Slot, variants through cva), Badge, Sheet and Dialog (on `@radix-ui/react-dialog`). Port the structure and logic from shadcn/ui source (new-york, MIT). Put the upstream licence and the source commit or URL in `src/ui/README.md`. Replace every Tailwind class with design-system CSS classes that use tokens only (no hex, no px except where RULES.md allows). `src/ui/` is internal: not exported to screens.
3. Rebuild on it, public APIs unchanged: `ProductCard`, `Button`, `IconButton`, `Badge`, `CartDrawer`, `Dialog`. For `Dialog`, the desktop till relies on its blocking mode, information mode, focus on open, focus return and Escape behaviour: all stay identical.
4. Fix the « Nos coups de cœur » card spacing (consistent internal padding and gaps through Card parts, aligned prices and buttons across a row) and centre the cart icon in the `StoreHeader` cart button when the count is zero (no space reserved for a missing badge). Touch targets at least 48 px.
5. Stories for the new base and the fixed states. Update INDEX.md and RULES.md (the base layer, the « never import src/ui from apps » rule, the attribution).
6. Green: `pnpm --filter @kilo/design-system test`, `build-storybook`, `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/store test`, typecheck and lint. Run the desktop e2e that open dialogs (at least m5-acceptance, register-tabs, pos-layout) and report.
7. After screenshots at the same sizes in the report.
8. Do not edit `apps/`: if a screen needs a change, report it for frontend-builder.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-DSY-040: <summary>`.
