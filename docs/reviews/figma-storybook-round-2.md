# Review: figma-storybook, round 2

- Reviewer: reviewer (opus)
- Branch: `kilo/figma-storybook` against the round-1 commit `ed7b8d9` (28 commits), base `origin/main`
- Commit reviewed: 0b64f8c (« Merge K-PLT-157 »)
- Date: 2026-12-29

## Verdict

REQUEST_CHANGES

All ten round-1 findings are closed, and every local suite passes, including the Figma staleness check. But GitHub CI is red on the HEAD commit. Two flaky unit tests from before this iteration keep failing the `checks` job (F1). Because of that, the new machine-independent check has never run on the GitHub runner, which is the machine it was written for. A small existing issue is also new to this report: an invalid `KILO_DEVICE_TOKENS` prints its raw value, tokens included, to the log (F2).

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | lockfile change: only the three DS devDependencies, at the versions already in the lockfile |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm -r test` (PostgreSQL env set) | pass | core 771, design-system 746 (112 files), db 544 (+1 skipped), server 533 (+2 skipped), store 47, desktop 581, server-launcher 22 |
| `node --test scripts/*.test.mjs` (PostgreSQL env set) | pass | 45/45 |
| `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node scripts/package-figma-plugin.mjs --check` | pass | 3 min 17 s. « generated Figma files are up to date » with Chromium 158. `git status` is clean afterwards, so the committed files were restored. |
| store Playwright (`CI=1`, `--trace off`, pre-installed Chromium) | pass | 28/28 |
| desktop Playwright (same, PostgreSQL env set) | pass | 40 passed, 1 skipped (M5 C: a `kilo` database already exists on this host, an environment skip) |
| GitHub CI, run 52626775852 on 0b64f8c | fail | `checks`: `MobileScan.test.tsx:115`. `e2e` skipped (F1) |
| GitHub CI, run 52625958348 on 59cae2d | fail | `checks`: `TicketLine.test.tsx:222` (F1) |
| GitHub CI, run 52623043407 on 405b8d5 | fail (infra) | `e2e`: « Docker pull failed / Data limit exceeded » on the postgres service |
| GitHub CI, runs on 75c6b53 and a78d9fb | fail | `e2e` « Figma files are up to date », about 13 700 to 14 000 changed lines. That was the old byte comparison, before K-PLT-156. |
| `uv run pytest` | not run | no analytics change |

The new Figma check (K-PLT-156 and K-PLT-157) has never run on the GitHub runner. Each later run stopped before the step: one on infrastructure, two on unit-test flakes.

## Round-1 findings

| Round 1 | Status | Evidence |
| --- | --- | --- |
| F1 decorator-wide variants | closed | Variant roots in `kilo-ds.json` are sized to their content: Button `md` 91 to 174 px, Icon 24x24. 14 of 98 first variants are still wide, and all 14 are layout or full-screen components. The 8 variant roots with a `bg` fill are `kl-page` roots (PageLayout, OrderQueue), which paint that background themselves. |
| F2 re-run under the page limit | closed | Probe, fake API with `maxModes: 1, maxPages: 3`: three runs in a row each end with « Terminé ». Pages stay `Page 1, Couverture, Tokens`. With three pages that the user made, the run fails with the French `NO_PAGE` message and leaves the variables untouched. |
| F3 partial typography | closed | `bindTypography` (`code.src.js:311`). Every `tb` role and field in the data maps to an existing `Typographie/typo/<role>/<champ>` variable (checked over all nodes) |
| F4 letter spacing and italic | closed | labels such as `Bricolage Grotesque 30/34 800 -0.01em italique, proche de Display/title`. 8 italic texts are captured as `it`. |
| F5 1.5 px borders, padding token | closed | stroke widths include `1.5`. `strokesIncludedInLayout` is set on the 820 frames that have a `bd` border |
| F6 date | closed | `lib/date.mjs`. The date comes from the author date of the last commit that touched the inputs, or from `KILO_FIGMA_DATE`. |
| F7 FIGMA.md | closed | release asset first, then « Download ZIP » or « Source code », the path to `manifest.json`, TTF from Google Fonts, and the WOFF2 warning |
| F8 orchestrator edit | closed | reverted, then redone by K-PLT-151 (build-agent) |
| F9 two totals | closed | one `totals` object, used by the cover and by the final log line |
| F10 nits | closed | The comment now says ES2019. The devDependencies are declared (by build-agent under K-PLT-151). The Storybook domain is a plugin field. `KILO_STORYBOOK` errors are in French. `release.yml` and `ci.yml` check `storybook/index.html`. The disabled axes now render (K-DSY-043 and K-DSY-044). |

## New code

### Digest and staleness (K-PLT-154, K-PLT-156, K-PLT-157, K-DSY-046)

- Order of checks: the fingerprint (`meta.sources` against `sourcesFingerprint`) runs before Chromium. Then the digest of the committed files is compared with a fresh one. Then `code.js` must embed the committed `kilo-ds.json`, and its plugin source must equal the fresh one.
- False negatives. Any edit to a listed input changes the fingerprint, geometry-only edits included. I probed CSS, CRLF and a stray file. A change to `kilo-ds.json` alone that touches tokens, texts, fills or bindings is caught by the digest. A geometry-only hand edit of `kilo-ds.json`, or a dependency upgrade (`pnpm-lock.yaml`, DS `package.json`) that only moves things, is not caught. CI.md documents this as a known limit. `packages/design-system/scripts/build-storybook.mjs` is not an input, but it is a thin wrapper. Acceptable.
- False positives. The fingerprint reads the filesystem, not git, so an untracked file in an input directory changes it (F4). Any edit of the root `package.json` changes it too, not only the version (F5). CRLF checkouts are normalised (probed: CRLF `kilo.css` gives the same hash).
- Restoring the committed files: the restore runs in `finally` on every code path, so a generator failure, a stale result and a successful packaging all restore them. Probed by the real `--check`: the tree is clean afterwards. A signal kills the process without running `finally` (F7).
- Digest robustness across Chromium builds: I could not test it. Only Chromium 158 is installed, while the runner uses 153 (`playwright-core` 1.63.0, revision 1243). The serializer still drops nodes on measured geometry (`serialize.mjs:185-187`, zero-size boxes). A node that is zero size on one build and not on another would change the digest. Only a green `e2e` run on GitHub settles this (F1).

### Release job

- `build-figma-plugin` (`release.yml:253`): installs Chromium in `packages/design-system`, which now declares `@playwright/test`, runs the check, and zips the freshly generated `code.js`. The job asserts that the archive contains exactly the three files. `zip -D` writes no directory entries, and the expected list is in `LC_ALL=C` order. `publish` needs the job and `pick`s the exact file name, and `SHA256SUMS` covers it (`kilo-*`). The release body gets a line for it. The shipped `code.js` carries the runner's measurements and not the committed ones. That is intended and documented in CI.md.

### CheckoutForm fieldset (K-DSY-044) and store Checkout

- `CheckoutForm.tsx:60`: the children are wrapped in `<fieldset className="kl-checkout__fields" disabled>`. `orders.css` resets the fieldset (border, padding, margin, `min-width: 0`) and keeps the `space-6` gap, so the layout is unchanged. The test checks that the fields stay mounted (typed text survives a toggle).
- Store: `apps/store/src/screens/Checkout.tsx:175` never passes `disabled` and passes only `loading`, so the store's fields stay editable while an order is being sent, as before. The store e2e suite (28/28) is green.
- Slots: `.kl-slots__slot[disabled]` keeps the strike-through only for slots that are full or past. A slot disabled through the fieldset is muted but not struck through. Correct.
- Contrast of the disabled look: `ink-muted` on `surface-sunken` is 6.59:1 in light and 8.47:1 in dark. New CSS uses tokens only.

### Startup env (K-PLT-152, K-PLT-153)

- `readStartupEnv` runs first in `main.ts:36`. A bad value prints one French line and exits with code 1. Launcher mode rethrows into `reporter.error`. Probed on `dist/main.js`: `KILO_STORYBOOK=peut-etre`, `KILO_HOSTED=oui` and a short `KILO_ORDER_TOKEN_SECRET` each give one French line. The secret message never contains the value (unit test, and the probe output). `orderTokenSecret` and `storybook` are passed to `buildApp`, so they are not parsed twice from env.
- Not covered: `KILO_DEVICE_TOKENS` (F2), `KILO_TRUST_PROXY=maybe` (English stack trace from `@fastify/proxy-addr`) and `PORT=abc` (English `validatePort` stack trace).

### Plugin against the real Figma API (from knowledge, Figma not runnable here)

- `preparePages` reuses the pages tagged `kilo` in order and then calls `figma.createPage()` until it throws. On Starter, `createPage` throws past the page limit, so this budget detection is sound. Pages are created only after the confirmation and before any variable or style is written. `emptyPages` calls `PageNode.loadAsync()` before reading children, which `dynamic-page` requires. The cover becomes the current page with `setCurrentPageAsync` before unused pages are removed, so the current page is never removed.
- `strokesIncludedInLayout`, `primaryAxisSizingMode`/`counterAxisSizingMode = 'AUTO'` (set after the children are added), `TextNode.hyperlink = {type: 'URL', value}` and `ComponentSetNode.documentationLinks = [{uri}]` (one link, the documented maximum) are real API members, used correctly. No node binds a width or height variable on an axis that hugs its content (checked over all nodes).
- `TextNode.setBoundVariable('fontSize' | 'lineHeight' | 'fontWeight', FLOAT variable)` is the typography-variable binding. The font is loaded first. Weight binding is skipped on Italic and SemiCondensed faces, which avoids a face switch to a font that is not loaded. This is the call with the most residual risk. Run it once in real Figma before announcing the feature.
- `catch {}` (optional catch binding) parses in the Figma sandbox. The header comment says so.
- Risk: the domain field is not validated (F6).

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | not applicable | no event write path changed |
| 2 | Sale never waits on the network | not applicable | no change to the till. The plugin keeps `networkAccess: none`. |
| 3 | Frozen price snapshots | not applicable | |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | DS CSS for fields and slots only |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | The plugin removes only pages tagged with its own plugin data, plus the children of those pages after confirmation. No application deletion path. |

## Design system

- No file under `apps/desktop/src/` changed in this iteration, so the grep for hardcoded visual values has no new hits.
- New DS CSS (`kilo.css:59-60`, `:73-76`, `orders.css`) uses only `var(--…)` tokens. `INDEX.md` lists the new disabled states (TextField, SearchField, TextArea, DateTimeField, Select, Checkbox, ConsentField, CheckoutForm). No new component, so `RULES.md` needs no change.

## Boundaries

Every changed file maps to its owner's paths: `.github/`, `scripts/`, `deploy/`, the manifests, CHANGELOG and CI.md belong to build-agent (K-PLT-151, 154 to 157). `apps/server/src/` and `docs/modules/platform.md` belong to K-PLT-152 and K-PLT-153. `packages/design-system/**` and `docs/design-system/**` belong to K-DSY-039 to 046. The DS `package.json` and the lockfile were changed by build-agent, not by design-system-agent.

## Findings

### F1 [BLOCKER] CI is red on HEAD, and the new Figma check has never run on the runner

- Where: GitHub run 52626775852 (0b64f8c), job `checks`. Root causes:
  - a) `apps/desktop/src/features/installer/MobileScan.test.tsx:115`
  - b) `packages/design-system/src/components/TicketLine/TicketLine.test.tsx:218-222` (run 52625958348)
- Both flakes predate this iteration. Neither file changed since round 1. Main CI was green, and both tests pass locally: 8 full desktop runs, 4 of them on a CPU-saturated host, and 22 TicketLine runs with 1 local failure.
- a) Diagnosis, reproduced deterministically. The test expects `store.all()` to hold events right after logout. The only events come from `kilo.recordStart()` and `kilo.recordSignIn()`, which `apps/desktop/src/app/services.tsx:579` and `:586` start fire-and-forget (`void …catch`). I delayed `MemoryEventStore.append` by 400 ms in a scratch setup file (vitest `--config` outside the repo). The test then fails with exactly the CI error: `AssertionError: expected 0 to be greater than 0` at line 115. The other 15 tests in the file pass.
  - Owner: frontend-builder.
  - Fix: seed the store with one event before `openFirstRun`, which is what the comment « The store already holds events written under this mobile identity » says, or wrap the assertion in `await waitFor(async () => …)`.
- b) Diagnosis, reproduced deterministically. Enter opens the swipe actions and schedules a `requestAnimationFrame` (`TicketLine.tsx:199`) that moves focus to the first action. The test calls `fg.focus()` and presses ArrowRight. If the rAF fires between those two steps, ArrowRight lands on the action button, and `onKeyDown` ignores it (`e.target !== fgRef.current`), so the line stays open. I replaced rAF with `setTimeout(cb, 16)`, the jsdom frame time, in a scratch setup file. The test then fails at `TicketLine.test.tsx:222:22`, as in CI. With 2, 4, 8, 12 or 30 ms it passes.
  - Owner: design-system-agent.
  - Fix: in the test, `await waitFor(() => expect(firstAction).toHaveFocus())` after Enter, then `fg.focus()`. The component behaviour is correct.
- Then re-run CI. The `e2e` step « Figma files are up to date » must pass on GitHub, the first evidence that the digest holds across Chromium 153 and 158. If it fails, the step prints the names of the differing sections and components, which go to build-agent (K-PLT-156).

### F2 [MAJOR] An invalid `KILO_DEVICE_TOKENS` prints the device tokens to the log, with an English stack trace

- Where: `apps/server/src/auth.ts:40` (`JSON.parse(raw)`), reached from `app.ts:143`, and `main.ts:178` rethrows outside launcher mode.
- Reproduction: `PORT=39124 KILO_DEVICE_TOKENS='{"realtoken-AAAA-BBBB-CCCC-DDDD-EEEE": {"storeId":"s1" "deviceId":"d"}}' node apps/server/dist/main.js`. Node's uncaught-exception output quotes the source line, which is the whole raw value: `{"realtoken-AAAA-…": …}`, then `SyntaxError: Expected ',' or '}' …` and a stack trace. A value that is not JSON (`tok-SECRET-0123456789`) is echoed in full the same way. A value with the wrong shape (`[1]`) gives an English stack trace without the value.
- Expected: one French line naming the variable, without its value, as K-PLT-153 does for the other startup variables. Device tokens are bearer credentials (`docs/pilot/runbook.md:309`), and hosting panels (Hostinger) keep stderr.
- Actual: the credentials go into the log on a simple typo. This predates the iteration, so it is not a regression. It is still a secret in the logs, hence MAJOR.
- Owner: backend-builder.
- Fix: parse it in `readStartupEnv` (`startup-env.ts`), catch the `SyntaxError`, and throw `KILO_DEVICE_TOKENS : valeur non reconnue, le serveur ne démarre pas. …` without the value. Pass the parsed `DeviceTokens` to `buildApp`. Do the same for `KILO_TRUST_PROXY` and `PORT` (English stack traces, no secret). Add a `package.test.ts` case asserting that stderr is one line and does not contain the token.

### F3 [MINOR] `PORT` and `KILO_TRUST_PROXY` still stop with English stack traces

- Covered by the F2 fix task, listed separately so that it can be split off. Owner: backend-builder.

### F4 [MINOR] The sources fingerprint hashes untracked files

- Where: `packages/design-system/figma/lib/sources.mjs:14-19` (`readdirSync`, not git)
- Reproduction (scratch copy of the inputs): adding `packages/design-system/src/notes.md` changes the fingerprint.
- Scenario: a developer has a stray untracked file in `src/` (notes, a story in progress) and regenerates. The committed `meta.sources` then includes a file that CI never sees, and CI fails with « sources changed, regenerate », a message that the next regeneration on the same machine does not fix.
- Owner: design-system-agent.
- Fix: list files with `git ls-files -z -- <inputs>` when git is available, and fall back to the directory walk otherwise. Add a test for an untracked file.

### F5 [MINOR] Any edit of the root `package.json` forces a Figma regeneration

- Where: `packages/design-system/figma/lib/date.mjs:6` (`'package.json'` in `INPUTS`). The generator reads only `version` from it (`generate.mjs:176`).
- Reproduction: adding a root script changes the fingerprint (probed).
- Scenario: build-agent adds a root script or devDependency. The CI `e2e` job then fails until someone with Chromium regenerates the Figma files, for a change that cannot affect them.
- Owner: design-system-agent, with the CI.md wording updated by build-agent.
- Fix: hash `{ version }` from the root `package.json` instead of the whole file.

### F6 [MINOR] The plugin's domain field is not validated

- Where: `packages/design-system/figma/plugin/code.src.js:652` (`originOf`), used at `:492` (`hyperlink`) and `:624` (`documentationLinks`)
- Scenario: the user types `kilo example.fr` or pastes text with a typo. `originOf` gives `https://kilo example.fr`, which is written to every link. Figma may reject an invalid URI in `documentationLinks` or `hyperlink` (not verifiable here). That would happen after variables and styles have been rewritten and the pages emptied. In the fake API the run completes with the broken links (probed).
- Owner: design-system-agent.
- Fix: accept only `^(https?://)?[a-z0-9.-]+(:\d+)?$` (the sandbox has no `URL` global). Otherwise log « Adresse ignorée » and keep relative links. Add a fake-API test.

### F7 [NIT] Interrupting `--check` leaves regenerated files in the tree

- Where: `scripts/package-figma-plugin.mjs:76-88`. `finally` does not run when Ctrl-C or SIGTERM kills the process.
- Owner: build-agent.
- Fix: restore on `SIGINT` and `SIGTERM`, or let the generator write to an output directory so that the tree is never touched.

### F8 [NIT] A stale-Figma failure hides the e2e results

- Where: `.github/workflows/ci.yml:143-144`. The step runs before `pnpm e2e` in the same job, so a missed regeneration also skips both Playwright suites.
- Owner: build-agent.
- Fix: move the check after `pnpm e2e`, with `if: always()`, or into its own job.

### F9 [NIT] Smaller points

- `generatedDate` reads git at generation time. Regenerating before the commit that changes the sources stamps the previous input commit's date, and a later regeneration on a clean tree then changes `meta.date` only. CI is not affected because the check passes the date back. Owner: design-system-agent. Fix: none needed. Optionally mention it in FIGMA.md.
- The `PageLayout` story « Till 1280 X 800 » comes out 1024 wide in Figma, because the story viewport is not applied to full-screen stories. Owner: design-system-agent.
- Page names carry task IDs from INDEX.md section titles (« Storefront (K-DSY-024) »), unchanged from round 1. Owner: design-system-agent, optional.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-158 | frontend-builder | haiku | F1a | `pnpm --filter @kilo/desktop exec vitest run src/features/installer/MobileScan.test.tsx`, and it also passes with `MemoryEventStore.append` delayed by 400 ms (the probe above) |
| K-DSY-047 | design-system-agent | haiku | F1b | `pnpm --filter @kilo/design-system exec vitest run src/components/TicketLine`, and it also passes with `requestAnimationFrame` replaced by `setTimeout(cb, 16)` |
| K-PLT-159 | backend-builder | sonnet | F2, F3 | `pnpm --filter @kilo/server test -- startup-env package`. A bad `KILO_DEVICE_TOKENS` gives one French stderr line without the token. |
| K-DSY-048 | design-system-agent | sonnet | F4, F5, F6 | `pnpm --filter @kilo/design-system test -- figma && node --test scripts/package-figma-plugin.test.mjs`, then regenerate and commit the two files |
| orchestrator | orchestrator | none | F1 | after the merges, a GitHub CI run on `kilo/figma-storybook` with `checks` and `e2e` green, including « Figma files are up to date » |

F7 to F9 are optional. Only F1 and F2 block approval. If the human prefers to schedule F2 separately, since it predates this iteration, F1 alone blocks.

## Probes run

- Plugin on the fake API: three runs in a Starter file (`maxPages: 3`, `maxModes: 1`) each end with « Terminé ». A Starter file whose three pages belong to the user fails with `NO_PAGE` and creates no variables. A domain with a space is accepted (F6). A domain given as a full URL is normalised to the origin.
- Data checks over `kilo-ds.json`: variant widths, roots with a `bg` fill, stroke widths, `bd` and `it` counts, typography labels, that every `tb` binding resolves to an existing variable, and no width or height binding on an axis that hugs its content.
- Fingerprint on a scratch copy of the inputs: the clean copy matches the committed `meta.sources`. An untracked file and a root script both change it. CRLF does not.
- Real `--check` with Chromium 158: passes, and the tree is clean afterwards.
- Server `dist/main.js` with bad `KILO_STORYBOOK`, `KILO_HOSTED`, `KILO_ORDER_TOKEN_SECRET`, `KILO_DEVICE_TOKENS` (three forms), `KILO_TRUST_PROXY` and `PORT`: results in F2 and F3.
- MobileScan: 8 full desktop runs (4 on a saturated CPU) and 6 single-file runs passed. Delaying event appends by 400 ms reproduces the CI failure exactly.
- TicketLine: 22 plain runs gave 1 failure. A 16 ms rAF reproduces line 222 every time.
- Contrast of the disabled look: 6.59:1 (light), 8.47:1 (dark).

## Open questions for the human

- F2 predates this iteration. Should it block this merge, or go into the next one?
