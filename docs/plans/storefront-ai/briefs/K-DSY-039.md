# K-DSY-039 — theme override contract, bundled fonts, three presets

Owner: design-system-agent. Acceptance: the K-DSY-039 row and the « Skill ui-ux-pro-max » section of docs/plans/storefront-ai.md (decision 8: bundled OFL font files, no CDN, no npm dependency; fonts may be fetched once from github.com repositories of the font projects, with each OFL licence committed beside the files).
1. A documented list of overridable CSS variables (brand colours, surface tint, radius scale, heading and body font from an allowlist). Everything else is locked. A pure validator in the design system (exported) that takes a theme object and returns errors, including WCAG AA contrast for text on brand and surface colours; K-PLT-143 will call it.
2. A font allowlist of at most 6 families (woff2, latin and latin-ext subsets, the weights the system uses).
3. Three presets « épicerie vrac », « primeur », « bio nature », proposed with the ui-ux-pro-max skill, all passing the validator. A story shows the storefront home with each.
4. Tests, stories, INDEX and RULES updated. K-DSY-038 runs in parallel and also edits INDEX.md: keep your INDEX edits to your own rows.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-DSY-039: <summary>`.
