# Figma + Storybook review round 1 fixes

Read `docs/reviews/figma-storybook-round-1.md` first.

Orchestrator decisions (provisional, reported to the human):
- **Q1.** Storybook stays on the store's origin. `KILO_STORYBOOK=0` hides it, as already documented (« Décision provisoire »).
- **Q2.** Do not change the 24 px line height of buttons and chips now, since that would be a visual change. The plugin binds what it can (F3), and the cover page explains the remaining écarts by kind.
- **Q3.** The compose edit `c2ebd61` is put to the human.

## K-DSY-039..043 (design-system-agent, sonnet, one agent, one commit per task)

- **K-DSY-039 (F1).** Serialize the component root, not `#storybook-root` and its decorator. Variants must be sized to their content, with `layoutSizing` HUG where the DOM does. Full-width layout components (pages, hero, panels) keep a sensible story width. Test it: a Button is under 300 px wide and an Icon is under 48 px.
- **K-DSY-040 (F2).** Re-runs in a file limited to 3 pages (Starter) must work.
  - Reuse the pages the plugin created before instead of creating new ones.
  - Check the page budget before writing anything.
  - Fail with a clear French message before touching variables or styles.
  - Add a fake-API test for a second run under the limit.
- **K-DSY-041 (F3 to F6, plugin and generator NITs of F9 and F10).**
  - Bind partial typography: font size, line height and weight variables separately when the full role does not match.
  - Capture letter spacing and italic.
  - Keep 1.5 px borders as 1.5 px.
  - Set `strokesIncludedInLayout` so padding keeps its token.
  - Make the output deterministic: the generated date comes from the last git commit date of the inputs, or from an env override.
  - Use one écart total, with the same definition in the data and in the log.
  - Fix the stale comment.
  - Declare the dev dependencies the generator uses in the package (they are already in the root lockfile, so no new dependency).
  - Make the Storybook link absolute and configurable: a domain field in the plugin UI.
- **K-DSY-042 (F7).** FIGMA.md must work for a non-developer:
  - how to get the plugin folder without git: the GitHub release « Source code » zip, or a new release asset `kilo-figma-plugin-<v>.zip` (ask build-agent; note it in your report);
  - fonts: provide or point to TTF/OTF downloads of the families, from their official source in docs/design-system/source if present, else the font's official site name.
- **K-DSY-043 (R-G3, found by K-DSY-038).** The `disabled` state must show the sunken, muted look R-G3 requires on TextField, DateTimeField, Checkbox, ConsentField and SearchField. Use tokens only, and add tests and stories.

At the end:
- regenerate kilo-ds.json and code.js;
- run the DS tests, typecheck, `pnpm lint` and prettier;
- run `pnpm --filter @kilo/design-system figma` twice, with no diff;
- run the store and desktop Playwright suites, since K-DSY-043 touches shared fields.

Report the new counts: variables, styles, sets, variants, écarts by kind.
