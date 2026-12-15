# Module: design-system (DSY)

The Kilo design system already exists. It is the only source of UI building blocks. This module file tells agents how to use and extend it.

## Where it lives

- Package: `packages/design-system/` (if the real path differs, replace it in `CLAUDE.md`, this file and the agent files)
- Rules: `docs/design-system/RULES.md`
- Component index: `docs/design-system/INDEX.md` (one line per component with props and states)
- Tokens: `packages/design-system/tokens/`

If any of these files is missing, stop and escalate to the orchestrator. Do not invent a substitute.

## Rules for every agent

1. Read `RULES.md` and `INDEX.md` before any UI work.
2. Use existing components and tokens. No raw colors, spacing, font sizes, shadows or one-off CSS in app code.
3. Need something new: file a component request through the orchestrator. Do not build a local copy in `apps/desktop/src`.
4. Reviewer checks every UI diff against the index. A local reimplementation of an indexed component is a MAJOR finding. A hardcoded visual value is a MAJOR finding.

## Owner

design-system-agent (sonnet) extends the system: new components, token additions, rule updates, index upkeep. It reuses and extends existing components before creating new ones, and lists breaking changes with their usages.

## Component request format

```
COMPONENT REQUEST
name: <proposed name>
used in: <screen or flow, task id>
states: <default, pressed, disabled, loading, error, domain states>
props: <name: type>
reuse check: <indexed components considered and why they do not fit>
```

## MVP component needs to verify against the index

ProductTile (normal, low stock, out of stock, pinned, dynamic with reason chip), ZoneGrid, TicketLine, TicketTotal, WeightReadout, PriceTag, StockBadge, ScanInput, LotCard, DlcChip, LabelPreview, NumPad, ConfirmDialog, Toast, Table. Anything missing from the index becomes a request.

## Escalation triggers

- A rule in RULES.md conflicts with a spec requirement (touch target, contrast, number display).
- A token change would alter existing components.
- A breaking API change to an indexed component.
