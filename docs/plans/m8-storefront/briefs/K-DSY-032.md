# Task brief: K-DSY-032 HeroBanner cut-out fit, larger subjects on plates

- Module: design system · Agent: design-system-agent · Model: sonnet · Wave 4 · Follows K-DSY-031
- Source: K-PLT-122 follow-up component request, and orchestrator review of the landing at 1280 px.

## Owned paths

`packages/design-system/`, `docs/design-system/`.

## Changes

1. `HeroBanner`: a `fit?: 'cover' | 'contain'` option, global and per slide (slide value wins). `contain` shows a transparent cut-out uncropped on the slide's soft tint with the same ground shadow as ProductImage contain; on a 390 px phone the subject is never cut. Default stays `cover`.
2. `PlateCluster`: subjects read too small, especially on the small plate (a pear is tiny at 1280 px). Reduce the inner padding so the subject fills about 70 to 75 % of the plate diameter, at every plate size, desktop and mobile.
3. Stories (HeroBanner with cut-out slides, desktop and mobile), tests, INDEX.md.

## Acceptance

DS tests, typecheck, lint, `pnpm exec prettier --check packages/design-system docs/design-system` green. Screenshots at deviceScaleFactor 1 (outside git) of the Home story at 1280 and 390, which you look at and judge.

## Working rules

Setup: `git fetch origin kilo/m8-wave4 && git switch -C $(git branch --show-current) origin/kilo/m8-wave4` (HEAD includes "M8: briefs K-DSY-032, K-PLT-127"), `pnpm install --frozen-lockfile`. Tokens only, no new dependency. Commit `K-DSY-032: <summary>` with trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Never push, never `git add -f`. Report in the standard format.
