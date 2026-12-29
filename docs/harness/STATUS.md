# Status

- M1 Platform and receiving: DONE. Round 2 APPROVE; merged to `main` 2026-12-15 (CI run 49540781496 green, human packet `docs/reviews/m1-receiving-human-packet.md`).
- M0 Foundations: DONE. Round 4 APPROVE; merged to `main` 2026-12-15 (human packet `docs/reviews/m0-foundations-human-packet.md`).
- M2 Checkout: DONE. Review round 3 APPROVE; human packet `docs/reviews/m2-checkout-human-packet.md`; merged to the working branch and main. Next: M3 (pricing and labels).
- M3 Pricing and labels: DONE. Review round 2 APPROVE; human packet `docs/reviews/m3-pricing-labels-human-packet.md`; merged to the working branch and main (main CI run 49673007902 green). Next: M4.
- M4 Dynamic register and compliance: DONE. Review round 4 APPROVE; human packet `docs/reviews/m4-dynamic-compliance-human-packet.md` (15 fiscal questions open); merged to the working branch and main (main CI run 49786506359 green, 6 jobs). Next: M5.
- M5 Pilot readiness: DONE. Review round 2 APPROVE; human packet `docs/reviews/m5-pilot-human-packet.md`; merged to the working branch and main. Next: M6 first release.
- M6 First release: DONE. Review round 6 APPROVE (`docs/reviews/m6-release-round-6.md`), human packet `docs/reviews/m6-release-human-packet.md`. Merged to the working branch and main, released as v0.0.1. Round-6 follow-ups (F1 relative `http:host` address, F2-F4 nits) carried into M7.
- M7 Pilot feedback: DONE. Review round 4 APPROVE (`docs/reviews/m7-pilot-feedback-round-4.md`, after main CI fixes K-PLT-113..115), human packet `docs/reviews/m7-pilot-feedback-human-packet.md`. Merged to the working branch and main; release v0.0.2 by Release workflow dispatch (draft, the human publishes it). Provisional items M7-1 to M7-7 in the checklist.
- M8 Boutique en ligne (click & collect), phase 1: IN_PROGRESS. Plan `docs/plans/m8-storefront.md`, branch `kilo/m8-storefront`. Wave 1 running (K-DSY-024, K-PLT-116, K-ANA-010). Release 0.0.3 after APPROVE. Phase 2 (accounts, orders, hosting) is M9 and needs invariant 10 changed (human confirmation).
- UI feedback (15 items, 2026-12-23, session eager-keller): REVIEW round 3 CHANGES_REQUESTED (F16), fixed in K-PLT-136, awaiting HUMAN decision (docs/reviews/ui-feedback-human-packet.md). Plan `docs/plans/ui-feedback.md`, branch `kilo/ui-feedback` (cut from `kilo/m8-wave4`), working branch `claude/eager-keller-1pi265`. Wave 1: K-DSY-031, K-DSY-032.
- Storefront AI images and site customisation (2026-12-25…): APPROVED with default decisions, plus shadcn base layer and store fixes (wave 0). REVIEW round 3 APPROVE at 67ced0f, awaiting HUMAN review (packet docs/reviews/storefront-ai-human-packet.md), on `kilo/storefront-ai`. Plan `docs/plans/storefront-ai.md`.
- Installation et déploiement ultra simples (2026-12-27): TEST green at ca3f77a (Windows CI installer job pending, VC++ pin open), REVIEW round 1 next. Plan APPROVED 2026-12-29 with default decisions, `docs/plans/install-simple.md`, branch `kilo/install-simple` (cut from kilo/storefront-ai).
- Human rule (2026-12-16, fiscal): fiscal, NF525 and security questions do not block. Each is written in the milestone plan and in `docs/plans/post-mvp-checklist.md`; where it shows on screen, the UI flags it as « Décision provisoire » with the placeholder in force.
- Human rule (2026-12-16, delivery): once a milestone is done (APPROVE, merged to main, main CI green), go straight on to the next milestone without waiting, until a first release is published.
- Human rule (2026-12-16, git): every merge the orchestrator makes (task branch into a feature branch, feature branch into the working branch, working branch into main) is made under the human's GitHub profile: `git -c user.name=R4ph3rd -c user.email=43202876+R4ph3rd@users.noreply.github.com merge --no-ff ...` (GitHub no-reply address, never the private email). Task commits by agents keep their own identity.
- Human rule (2026-12-16): keep looping review and fixes until the reviewer approves before returning to the human; the three-round cap no longer stops the loop.
- Working branch: `claude/vibrant-rubin-wv6b4n`. Routing notes live here, not in review files.

## M0 tasks

| ID | Owner | Model | State |
| --- | --- | --- | --- |
| K-PLT-001 | build-agent | sonnet | DONE (892c7c5) |
| K-DSY-001 | design-system-agent | sonnet | DONE (41d0c4f) |
| K-PLT-002 | backend-builder | sonnet | DONE (5128f27) |
| K-ANA-001 | analysis-agent | sonnet | DONE (972152b) |
| K-PLT-003 | build-agent | sonnet | DONE (a1eac51) |
| K-PLT-004 | frontend-builder | sonnet | DONE (bff1bc2) |
| K-PLT-002b | backend-builder | haiku | DONE (51449a9) |
| K-PLT-004b | build-agent | haiku | DONE (438662c) |
| K-PLT-004c | frontend-builder | haiku | DONE (65a1c6d) |
| K-DSY-001b | design-system-agent | sonnet | DONE (73f6ea2) |
| K-PLT-001c | build-agent | haiku | DONE (6a94572) |

## Open escalations

- [human] FISCAL: closure format, signing and archive of day.closed / month.closed are placeholders (K-PLT-002).
- [human] Scoring rule interpretations chosen by analysis-agent (weekday factor, cold-start rank, eligibility), listed in analytics/README.md (K-ANA-001).
- [human] Review questions (round 1): floor-price reading, arrival decay 72 h, anchoring the chain head (FISCAL), DS money props as micro-euros (default applied).
- [human] Weighed-label EAN-13 layout (13-digit 2IIIIIPPPPPPC default) to confirm with a store sample.
- [human] Open Food Facts terms of use; GTIN sent as 13 digits.
- [human] Capacitor 9 (latest) needs Node 24 and Java 21 in the mobile CI jobs; pin to 7 if preferred (K-PLT-003).
- [human] Dependencies added beyond the M0 list: @types/*, @eslint/js; internal link @kilo/core in @kilo/db.

## Open human decisions

- 2026-12-15 DECIDED (human, M3 packet): manual prices free in whole cents; bin label at every refill; prices always up to date everywhere (M4: weighed-label layouts); Retours stock-check marker in M4; Z of the current day at any hour; store name required at store setup, no demo fallback (M4). Server install: no startup block; a guided installer (explanations, database pre-checks, recommended two-account setup pre-filled, custom install possible), planned in M5.

- 2026-12-15 DECIDED (human): M0 review round 3 = CHANGES_REQUESTED only on build-android (SDK 37 not found by setup-android@v3). Human chose "diagnose, then fix": K-PLT-014a probe workflow, then K-PLT-014b install via the runner's sdkmanager. M0 merges to main only once Android is green (round 4 review).

- Certification route (NF525 vs attestation), cost and delay
- Share of supplier parcels with readable GS1 codes (phase 0 field measure)
- Scale models and protocol
- Thick client (Tauri) vs installable web app: Tauri chosen by default, web and mobile builds kept
- Commercial model
- Repackaging stores and full ingredient labels
- Bin QR code vs dropdown
- Pilot stores

## M1 tasks

| ID | Owner | Model | State |
| --- | --- | --- | --- |
| K-RCV-001 | backend-builder | sonnet | DONE |
| K-ANA-002 | analysis-agent | sonnet | DONE |
| K-RCV-002 | backend-builder | sonnet | DONE |
| K-PLT-005 | backend-builder | sonnet | DONE |
| K-PLT-006 | backend-builder | sonnet | DONE |
| K-RCV-003 | frontend-builder | sonnet | DONE |
| K-DSY-004 | design-system-agent | sonnet | DONE (e9036e1, +4728cbf exports) |
| K-PLT-013 | backend-builder | sonnet | DONE (5b621de) |
| K-RCV-004 | frontend-builder | sonnet | DONE (a27b25a; e2e 8/8, 20-line delivery 6.6-8.5 s) |
| K-DSY-005 | design-system-agent | sonnet | DONE (f179bcf, Numpad mask/integer/keyboard) |
| K-RCV-005 | frontend-builder | sonnet | IN_PROGRESS (PIN on masked Numpad) |

M0 fix tasks after round 3: K-PLT-014a/b/c (Android probe, runner sdkmanager, `platforms;android-37.0`) DONE.

## M2 tasks

| ID | Owner | Model | Wave | State |
| --- | --- | --- | --- | --- |
| K-POS-001 | backend-builder | sonnet | 1 | DONE |
| K-ANA-003 | analysis-agent | sonnet | 1 | DONE |
| K-DSY-006 | design-system-agent | sonnet | 1 | DONE |
| K-PLT-015 | backend-builder | sonnet | 1 | DONE |
| K-PLT-016 | build-agent | haiku | 1 | DONE |
| K-POS-002 | backend-builder | sonnet | 2 | DONE |
| K-PLT-017 | backend-builder | sonnet | 2 | SUPERSEDED |
| K-POS-003 | frontend-builder | sonnet | 3 | DONE |
| K-POS-004 | frontend-builder | sonnet | 4 | DONE |

M2 human decisions with defaults are listed in the plan (FISCAL Z content, cancelled lines recorded, ticket numbering, line rounding, discount split, zero-stock allocation, payment methods).
Question from K-RCV-004: may the receiver role access Étiquettes? Default: manager-only.

## Resume notes

- 2026-12-15 ~06:00 UTC: 5-hour usage limit reached; resumed 07:03 UTC. Restart reminders scheduled every 5 h while work remains.

## M3 tasks

| ID | Owner | Model | State |
| --- | --- | --- | --- |
| K-ANA-004 | analysis-agent | sonnet | DONE (71d6344) |
| K-PLT-034 | backend-builder | sonnet | DONE (031ee92, restored 345329b) |
| K-PRC-002 | backend-builder | sonnet | DONE (c93d27e) |
| K-PRC-001 | backend-builder | sonnet | DONE (7bc5cc2) |
| K-DSY-012 | design-system-agent | sonnet | DONE (1f78706) |
| K-PRC-003 | backend-builder | sonnet | DONE (8f45c42) |
| K-POS-020 | frontend-builder | sonnet | DONE (7e87984) |
| K-PRC-004 | backend-builder | sonnet | DONE (690fdc8) |
| K-PRC-005 | frontend-builder | sonnet | DONE (f3bc8cd) |
| K-PRC-006 | frontend-builder | sonnet | DONE (c4f8cdb) |
| K-PRC-008 | backend-builder | sonnet | DONE (b4128b0) |
| K-DSY-013 | design-system-agent | sonnet | DONE (307072e) |
| K-PRC-009 | frontend-builder | sonnet | DONE (a8b6d22) |
| K-PRC-007 | frontend-builder | sonnet | DONE (05b3221) |
| K-PRC-010 | frontend-builder | sonnet | DONE (39fd194) |

M3 notes: a stale preview server from a finished agent's worktree held port 4173, so e2e runs between the K-PRC-005 and K-PRC-007 merges reused an old build; stopped, and the full e2e reran green on a fresh build. Briefs now tell agents to stop preview servers they start.


## M5 tasks

| ID | Owner | Model | State |
| --- | --- | --- | --- |
| K-DSY-016 | design-system-agent | sonnet | DONE (a799cca) |
| K-ANA-008 | analysis-agent | sonnet | DONE (c90bfaf) |
| K-PLT-055 | backend-builder | sonnet | DONE (174d2f5, fix 3b03f70) |
| K-PLT-056 | backend-builder | sonnet | DONE (ae940b2) |
| K-PLT-057 | backend-builder | sonnet | DONE (80b6ccf) |
| K-PLT-058 | frontend-builder | sonnet | DONE (8cc2974) |
| K-PLT-059 | frontend-builder | sonnet | DONE (13e7048) |
| K-PLT-060 | frontend-builder | sonnet | DONE (abb1dbe) |
| K-PLT-061 | backend-builder | sonnet | DONE (c8854b5) |
| K-PLT-062 | build-agent | sonnet | DONE (4c657bb) |
| K-PLT-063 | build-agent | haiku | DONE (04e9906) |
| K-PLT-064 | backend-builder | sonnet | DONE (545a23d) |
| K-PLT-059b | frontend-builder | sonnet | DONE (5607cdf) |
| K-PLT-061b | frontend-builder | sonnet | DONE (e2a4d52) |
| K-PLT-065 | backend-builder | sonnet | DONE (fde97e5) |
| K-PLT-063b | backend-builder | haiku | DONE (31a9010) |
| K-PLT-066 | backend-builder | sonnet | DONE (69141d7) |
| K-PLT-067 | build-agent | sonnet | DONE (03b4776), CI log check pending |
| K-PLT-068 | backend-builder | sonnet | DONE (4c0ed11) |
| K-PLT-069 | frontend-builder | sonnet | DONE (c252687) |
| K-PLT-070 | build-agent | haiku | DONE (eb815ce) |
| K-PLT-071 | frontend-builder | sonnet | DONE (fb32860) |

## M6 tasks

| ID | Owner | Model | State |
| --- | --- | --- | --- |
| K-DSY-017 | design-system-agent | sonnet | DONE (557339b) |
| K-PLT-072 | backend-builder | sonnet | DONE (98e02d0) |
| K-PLT-073 | backend-builder | sonnet | DONE (c1b2e12) |
| K-PLT-074 | build-agent | sonnet | DONE (12ae965; ECR mirror fixes main CI Docker Hub 429) |
| K-PLT-075 | frontend-builder | sonnet | DONE (7e4f3ef) |
| K-PLT-076 | build-agent | haiku | DONE (2bb25b2) |

## UI feedback tasks

| ID | Owner | Model | Wave | State |
| --- | --- | --- | --- | --- |
| K-DSY-031 | design-system-agent | sonnet | 1 | DONE (33a56f0) |
| K-DSY-032 | design-system-agent | sonnet | 1 | DONE (2ba3ff7) |
| K-DSY-033 | design-system-agent | haiku | 2 | DONE (9986106) |
| K-POS-035 | frontend-builder | sonnet | 2 | DONE (82c15af) |
| K-POS-036 | frontend-builder | sonnet | 2 | DONE (2aafcc8) |
| K-PLT-126 | frontend-builder | sonnet | 2 | DONE (c3d9dd2) |
| K-PLT-127 | frontend-builder | sonnet | 2 | DONE (a965f70) |
| K-PLT-129 | backend-builder | sonnet | 2 | DONE (a610672) |
| K-PLT-128 | frontend-builder | sonnet | 3 | DONE (a2c0173; App/Workspace/fr hunks landed early in e7a1f17) |
| K-DSY-034 | design-system-agent | sonnet | 3 | DONE (a315f02) |
| K-PLT-130 | frontend-builder | sonnet | 3 | DONE (7c744ec) |
| K-DSY-035 | design-system-agent | sonnet | 4 | DONE (bc583cf) |
| K-POS-037 | frontend-builder | sonnet | 4 | DONE (e2e 37 passed, 1 env-skip) |
| K-PLT-131 | backend-builder | sonnet | test | DONE (core effectiveImageId tests) |
| K-PLT-132 | backend-builder | sonnet | R1-a | DONE (desktop test via K-PLT-133) |
| K-DSY-036 | design-system-agent | sonnet | R1-a | DONE |
| K-POS-038 | frontend-builder | sonnet | R1-b | DONE |
| K-PLT-134 | backend-builder | sonnet | R2-a | DONE |
| K-POS-039 | frontend-builder | sonnet | R2-a | DONE |
| K-DSY-037 | design-system-agent | sonnet | R2-a | DONE |
| K-PLT-135 | frontend-builder | sonnet | R2-b | DONE |
| K-PLT-136 | frontend-builder | sonnet | R3 | DONE (not re-reviewed) |
| K-PLT-137 | build-agent | sonnet | human request | DONE (Pages test build) |
| K-PLT-138 | backend-builder | sonnet | human request | DONE (trial load 24-28 min -> 6 s; fiscal storage change awaits human confirmation) |
| K-PLT-133 | frontend-builder | sonnet | R1-b | DONE |
