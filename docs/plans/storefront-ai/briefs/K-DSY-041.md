# K-DSY-041 — storefront follow-ups from K-DSY-039, K-PLT-142 and K-PLT-143

Owner: design-system-agent. All additive or bug fixes, public APIs unchanged unless a new optional prop is listed.
1. `BrandHero` and `SectionIntro`: long words never overflow at 360 px (fluid type with `clamp` from tokens and `overflow-wrap: anywhere` / hyphenation as a last resort). A story with 8 « M » words and with a 61-character shop name.
2. `StoreHeader`: an optional `logo?: {src, alt}` slot with its own sizing (max height from a token, any aspect ratio, never cropped), and the shop name still wraps on two lines then ellipsis.
3. `OfferCard`: rows share tracks like `ProductCard` (R-S2b) so titles align when one card carries the AI caption.
4. `IconButton variant="primary"`: add the missing CSS rule (brand fill).
5. Home story: space between section headings and their grids.
6. Tests, stories, INDEX and RULES updated. Report store-side changes for frontend-builder (logo slot adoption).

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-DSY-041: <summary>`.
