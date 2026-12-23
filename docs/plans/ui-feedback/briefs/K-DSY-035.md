# Task brief: K-DSY-035 SideNav scrolls inside the one-screen till page; reason-pin note

- Module: design-system · Agent: design-system-agent · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 4 (escalations of K-POS-035) · Branch: kilo/ui-feedback

## Goal

At 1280×800 the 11-item `SideNav` (`.kl-nav`, ~862 px) is taller than the one-screen page with an aside (`.kl-page--aside`, `overflow: hidden`, 800 px). Focus then scrolls the page by ~62 px: the TopBar is clipped and the pinned ticket footer ends at y≈714 instead of the window bottom (item 3 of the human request).

## Owned paths

packages/design-system/, docs/design-system/.

## Acceptance criteria

1. In a page with `aside`, the SideNav list scrolls inside its own column (`min-height: 0; overflow-y: auto` or equivalent) and the page itself never scrolls; TopBar stays fully visible; the aside ticket keeps the full window height. Story at 1280×800 with 11 nav items (Storybook viewport) and a CSS test like interaction.test.ts asserting the rule.
2. Focus ring of nav items stays visible inside the scrolling list (R-G2).
3. INDEX.md: ProductTile/dynamic-zone note updated: the till's dynamic zone no longer shows a reason pin (human request 2026-12-23, item 1); `reason` stays available for other uses.
4. `pnpm --filter @kilo/design-system test`, `typecheck`, `pnpm lint`, prettier, build-storybook green.

Working rules, commit format and report: docs/plans/ui-feedback.md. Commit `K-DSY-035: <summary>`. Work only inside your own worktree.
