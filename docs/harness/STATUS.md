# Status

- Current milestone: M0 Foundations
- Plan: `docs/plans/m0-foundations.md`
- Feature branch: `kilo/m0-foundations`
- Working branch: `claude/vibrant-rubin-wv6b4n`
- Review round: 3 (in progress). Round 1 CHANGES_REQUESTED → K-PLT-008, K-DSY-002, K-PLT-009, K-PLT-010. Round 2 CHANGES_REQUESTED (Android release job) → K-PLT-011 (build-agent: F1 F2), K-PLT-012 (backend-builder: F3 F7), K-DSY-003 (design-system-agent: F5 F10 F8 wording).
- Routing notes are kept here, not in reviewer-owned review files (round 2 F9).

## Tasks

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

- 2026-12-15 DECIDED (human): M0 review round 3 = CHANGES_REQUESTED only on build-android (SDK 37 not found by setup-android@v3). Human chose "diagnose, then fix": K-PLT-014a probe workflow, then K-PLT-014b install via the runner's sdkmanager. M0 merges to main only once Android is green (round 4 review).

- Certification route (NF525 vs attestation), cost and delay
- Share of supplier parcels with readable GS1 codes (phase 0 field measure)
- Scale models and protocol
- Thick client (Tauri) vs installable web app: Tauri chosen by default, web and mobile builds kept
- Commercial model
- Repackaging stores and full ingredient labels
- Bin QR code vs dropdown
- Pilot stores

## M1 (started in parallel on worktrees, merged after M0 lands)

| ID | Owner | Model | State |
| --- | --- | --- | --- |
| K-RCV-001 | backend-builder | sonnet | DONE (ccf5483) |
| K-ANA-002 | analysis-agent | sonnet | DONE (2d428d8) |
| K-RCV-002 | backend-builder | sonnet | DONE (948343f) |
| K-PLT-005 | backend-builder | sonnet | DONE (4c45e63, +a69e9f1) |
| K-PLT-006 | backend-builder | sonnet | IN_PROGRESS |
| K-RCV-003 | frontend-builder | sonnet | IN_PROGRESS (hit usage limit 06:xx UTC, WIP saved on branch kilo/wip-rcv-003, resumed 07:03) |
| K-PLT-006b | build-agent | haiku | DONE (e66f0b2) |
| K-RCV-004 | frontend-builder | sonnet | TODO |

## Resume notes

- 2026-12-15 ~06:00 UTC: 5-hour usage limit reached; resumed 07:03 UTC. Restart reminders scheduled every 5 h while work remains.
