# K-DSY-038 — AI image badge, SecretField, GuideSteps, PromptBlock

Owner: design-system-agent. Acceptance: the K-DSY-038 row of docs/plans/storefront-ai.md. Build on the `src/ui/` base layer from K-DSY-040 (R-M6) where it fits (Badge for the AI badge, Button for Copier/Remplacer/Retirer). Caption text « Image générée par IA, non contractuelle » is a prop with that default (placeholder S-1, legal check pending). `SecretField` never receives or renders the secret value after save: props are `{saved: boolean, onSave(value), onRemove(), onTest?()}`. `PromptBlock` copies with `navigator.clipboard` and a fallback, and announces « Copié » to screen readers. Tokens only, touch targets ≥ 48 px, stories and tests, INDEX and RULES updated. K-DSY-039 runs in parallel and also edits INDEX.md: keep your INDEX edits to your own rows.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-DSY-038: <summary>`.
