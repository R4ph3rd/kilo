# Plan: <title>

- Slug: <slug>
- Date: <YYYY-MM-DD>
- Branch: kilo/<slug>
- Status: DRAFT | APPROVED | IN_PROGRESS | IN_REVIEW | DONE

## Goal

<The outcome in two or three sentences.>

## Spec references

- <section of docs/specs/mvp-spec.md>

## Modules involved

<module list, one line each on what changes>

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance (command or test) |
| --- | --- | --- | --- | --- | --- |
| K-PLT-001 | platform | backend-builder | sonnet | none | `pnpm --filter core test` |

## Waves

1. Wave 1 (contracts and components): <task ids>
2. Wave 2 (implementation): <task ids, parallel>
3. Wave 3 (integration and e2e): <task ids>

## Risks and assumptions

- <risk, mitigation>

## Decisions needed from the human

- <decision, options, default if none is given>

## Definition of done

- All tasks DONE and verified
- `/test` green
- `/review` APPROVE
- Human review packet written
