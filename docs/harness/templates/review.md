# Review: <plan slug>, round <n>

- Reviewer: reviewer (opus)
- Branch: kilo/<slug> against <base>
- Commit reviewed: <sha>
- Date: <YYYY-MM-DD>

## Verdict

APPROVE | CHANGES_REQUESTED | BLOCKED

<Two lines on why.>

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm test` | pass | |
| `pnpm build` | pass | |
| `uv run pytest` (analytics) | pass | |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-MOD-NNN | <text> | yes/no | <test or command> |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok/violated/not applicable | |
| 2 | Sale never waits on the network | | |
| 3 | Frozen price snapshots | | |
| 4 | Scale weight unmodified | | |
| 5 | Rounding up, margin at or above target | | |
| 6 | FEFO allocation, bulk bin lot | | |
| 7 | No grid reorder during open ticket | | |
| 8 | No out-of-stock product in a top slot | | |
| 9 | Lot and expiry required for packaged goods | | |
| 10 | No deletion path, no customer data | | |

## Findings

### F1 [BLOCKER|MAJOR|MINOR|NIT] <title>

- Where: `<file>:<line>`
- Reproduction: <steps or command>
- Expected: <text>
- Actual: <text>

## Fix tasks (when CHANGES_REQUESTED)

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-MOD-NNN | <agent> | sonnet | F1 | `<command>` |

## Probes run

- <edge case probed, result>

## Open questions for the human

- <question>
