# Plan: UI feedback (15 items, 2026-12-23)

- Slug: ui-feedback
- Date: 2026-12-23
- Branch: kilo/ui-feedback, cut from `origin/kilo/m8-wave4` (6380570) because M8 is live in another session and touches the same till screens and the design system; M8's later pushes are merged in before review.
- Working branch for this plan: `claude/eager-keller-1pi265` (session branch). Merge to main only after review APPROVE **and** M8 merged to main first (this branch carries M8 commits).
- Status: IN_PROGRESS. The human asked to build directly (« Follow CLAUDE.md and plan, agents files to build »): the request itself is the plan approval.

## Goal (human request, verbatim summary)

1. Retirer les pastilles « Nouvel arrivage », « Top vente »… des tuiles de la zone dynamique.
2. Page de vente : des onglets (Zone dynamique, Épinglés, Catalogue) au lieu de trois sections empilées.
3. Le ticket prend toute la hauteur ; la zone total/paiement est en bas de page.
4. Passer de « Montant libre » à « Catalogue » ne doit pas décaler la mise en page.
5. Effets de survol partout sur les composants interactifs, documentés dans le design system (ex. tickets de Retours sélectionnables).
6. Tables : colonnes à largeur confortable (valeurs non tronquées), empilées à gauche avec un espacement, au lieu de s'étirer sur toute la page.
7. Retours : clic sur un ticket = fenêtre modale qui s'ouvre en étendant la ligne. Dans la fenêtre, éléments alignés en colonnes (« Rembourser » mal aligné). Remplacer le sélecteur espèces/carte/chèque + « Rembourser » par deux boutons « Rembourser en espèces » / « Rembourser par carte ». « Remettre en stock » coché par défaut.
8. Clôture Z : règle 6, et deux colonnes (valeurs à gauche, pavé numérique à droite).
9. Prix : tronquer le nom de produit trop long (au lieu de renvoyer le badge de coût à la ligne) ; toutes les cartes de même taille.
10. Étiquettes › Reconditionner un lot : champs de taille raisonnable, éventuellement deux colonnes.
11. Changer d'onglet dans Registre décale légèrement la mise en page (et la pastille « Magasin d'essai » de la barre du haut).
12. Registre : tri par clic sur l'en-tête (défaut : date d'arrivée ; 1 clic croissant, 2e décroissant, 3e retour au défaut), chevron d'état ; petits espacements entre groupes de lignes selon le filtre (ex. un groupe par jour).
13. Gestion › Caisse dynamique : aria-labels explicatifs sur les éléments.
14. Gestion › Remises : table à lignes déplaçables par une poignée (points façon Notion), sans boutons monter/descendre ; « Modifier » rend la ligne éditable en place et devient « Valider » ; « Supprimer » en contour, pas plein ; boutons plus petits ; table compacte (règle 6) directement dans la section sans titre redondant ; « Nouvelle remise » ajoute une ligne éditable.
15. L'application mobile n'est pas une copie de Kilo : elle sert uniquement à scanner QR codes et codes-barres pour réceptionner les commandes, et à prendre des photos pour remplir les fiches produits.

## Tasks

| ID | Owner | Model | Wave | Items | Depends on |
| --- | --- | --- | --- | --- | --- |
| K-DSY-031 | design-system-agent | sonnet | 1 | 5 (tables), 6, 12, 14 | - |
| K-DSY-032 | design-system-agent | sonnet | 1 | 2, 3, 4, 5, 7, 9, 11 | - |
| K-POS-035 | frontend-builder | sonnet | 2 | 1, 2, 3, 4 | K-DSY-032 |
| K-POS-036 | frontend-builder | sonnet | 2 | 6, 7, 8, 9 | K-DSY-031, K-DSY-032 |
| K-PLT-126 | frontend-builder | sonnet | 2 | 6, 11, 12 (Registre and other tables) | K-DSY-031, K-DSY-032 |
| K-PLT-127 | frontend-builder | sonnet | 2 | 10, 13, 14 | K-DSY-031 |
| K-PLT-129 | backend-builder | sonnet | 2 | 15 (photo contract, mobile upload) | - |
| K-PLT-128 | frontend-builder | sonnet | 3 | 15 (mobile app) | K-DSY-032, K-PLT-129 |

Briefs: `docs/plans/ui-feedback/briefs/`.

## Waves

1. K-DSY-031 and K-DSY-032 in parallel (worktrees; INDEX.md, RULES.md and tokens merge additively).
2. K-POS-035, K-POS-036, K-PLT-126, K-PLT-127 (frontend) and K-PLT-129 (backend) in parallel (worktrees; disjoint folders, `fr.ts` additive). K-PLT-129 may start now.
3. K-PLT-128 (mobile app) after K-PLT-129.
4. `/test` (build-agent, haiku), then `/review` (reviewer, opus), fix loop until APPROVE.

## Decisions by the orchestrator (provisional)

- U1 Item 7: refunds by cheque leave the Retours screen (the human listed cash and card only). The core still accepts `cheque`; nothing else changes. Listed in `docs/plans/post-mvp-checklist.md` as U-1.
- U2 Item 15: product photos taken on the phone are uploaded with the M8 storefront image route (`POST /v1/storefront/images`, mobile token must be allowed) and set as the product's `imageId`. If the server refuses mobile tokens on that route, K-PLT-128 escalates and backend work is added.
- U3 Item 2: the tab choice is kept while a ticket is open (invariant 7 unaffected: tabs do not reorder the grid). Default tab: Zone dynamique.
- U4 Item 6 is made the DataTable default (`layout` compact): columns take their content width plus a gap, the table is left aligned. A `fill` opt-in stays for the rare full-width case.
- U5 Item 12 grouping: by day when sorted by a date column (default), by value for other sort columns of low cardinality (type, product), no grouping otherwise.

## Working rules (every brief refers to these)

- Setup in your worktree: `git fetch origin kilo/ui-feedback && git switch -C $(git branch --show-current) origin/kilo/ui-feedback`, then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md first. UI work: `docs/modules/design-system.md`, `docs/design-system/RULES.md`, `docs/design-system/INDEX.md` first; only indexed components and tokens in app code. Missing component = escalation, never a local copy.
- Strings through i18n keys in `apps/desktop/src/i18n/fr.ts`, additive only (other tasks add keys in parallel; never rename or delete keys you do not own).
- No new dependency (escalate). No edit outside the owned paths.
- Tests: `pnpm --filter <pkg> test`, `pnpm --filter <pkg> typecheck`, `pnpm lint`, prettier on touched files. Desktop e2e: `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm --filter @kilo/desktop e2e -- --trace off` (port 4173 may be busy: use a config copy outside the repo on a free port). Update e2e specs your change breaks. Never `playwright install`.
- Fiscal and security questions do not block: placeholder, list it in the report, « Décision provisoire » (`features/Provisional.tsx`) where shown.
- Commit `K-<MOD>-<NNN>: <summary>` with trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEZfT5atLX8PxwSLJCg`. Add files by name, never `git add -A`. Never push.
- Never write outside your worktree.
- Report in `docs/harness/templates/agent-report.md` format, with the commit hash.

## Risks

- M8's K-POS-033 (unpushed, other session) edits SaleScreen and the ticket: merge conflicts when M8 lands. Resolution by the orchestrator at merge, keeping both intents.
- Item 3/4/11 layout shifts are most likely the page scrollbar appearing and disappearing: fixed once in the shell (`scrollbar-gutter: stable`) rather than per screen.

## Definition of done

All tasks merged on `kilo/ui-feedback`, `/test` green, reviewer APPROVE, merged into the working branch and pushed, human review requested.

## Review round 1 fixes (docs/reviews/ui-feedback-round-1.md)

Decision U6 (orchestrator, from the K-PLT-129 brief "latest event wins"): for a product image, the latest write wins, and an explicit manager removal (« Retirer l'image ») counts as a write. Moderation of phone photos before publication stays open as U-2 in docs/plans/post-mvp-checklist.md.

| Task | Owner | Model | Wave | Closes |
| --- | --- | --- | --- | --- |
| K-PLT-132 | backend-builder | sonnet | R1-a | F1 |
| K-DSY-036 | design-system-agent | sonnet | R1-a | F2 (DS), F4 (DS), F7 |
| K-POS-038 | frontend-builder | sonnet | R1-b | F2 (app), F3, F5 |
| K-PLT-133 | frontend-builder | sonnet | R1-b | F4 (app), F6, F8 |

Acceptance commands are in the round-1 review's fix-task table and in each brief.

## Review round 2 fixes (docs/reviews/ui-feedback-round-2.md)

U6 is refined: only an explicit removal marker removes an image. A settings save without an image and without the marker leaves the image unchanged. The human confirms U6 at the final review.

| Task | Owner | Model | Wave | Closes |
| --- | --- | --- | --- | --- |
| K-PLT-134 | backend-builder | sonnet | R2-a | F11 (contract) |
| K-POS-039 | frontend-builder | sonnet | R2-a | F12, F14 |
| K-DSY-037 | design-system-agent | sonnet | R2-a | F13 |
| K-PLT-135 | frontend-builder | sonnet | R2-b | F11 (UI) |

## Follow-up from K-PLT-138 (not scheduled)

- **Till slowdown after a trial load.** With no server, `SyncEngine.countPending` reads the whole unpushed log (about 15k events) after every append. Proposed fix in `packages/db/src/sync/engine.ts`: count as `head().seq - pushedSeq`. It needs a first change to the timing-dependent test `apps/desktop/src/features/auth/auth.test.tsx` « shows offline with the pending count » (wait for « Hors ligne · 2 en attente » before creating the second supplier, then expect 3). Two tasks: K-POS (frontend-builder, test), then K-PLT (backend-builder, engine).
