# K-PLT-141 — Réglages › Images IA and image status in Gestion › Boutique

Owner: frontend-builder (apps/desktop/src/). Depends on K-PLT-139, K-PLT-140, K-PLT-149, K-DSY-038 (all merged). Acceptance: the K-PLT-141 row of docs/plans/storefront-ai.md, plus:
1. Use only the server routes `/v1/stores/:storeId/ai-images` (GET status, PUT settings, PUT/DELETE key, POST key/test, POST generate; see apps/server/README.md and the contracts exported by `@kilo/core`: `AiImagesStatus`, `AiImageRequest`, ...). Never append AI events from the desktop: `Kilo` no longer has those commands (decision P2). Manager only.
2. Réglages › Boutique › « Images IA »: enable switch, provider (from the status `providers` list), model (text, shows « Décision provisoire » next to the default), daily cap (0–1000, default 50), `SecretField` for the key (saved / Remplacer / Retirer with a `Dialog` confirmation / Tester). Clear French errors for `secret_unset` (« Le serveur n'a pas de clé de chiffrement (KILO_SECRET_KEY) »), `daily_cap_reached`, bad key, server unreachable.
3. Gestion › Boutique: each product and basket shows its image status from the db queries (`storefrontProducts()` rows `image`/`generated`, `staleGeneratedImages()`): Photo perso / Image IA / En attente / Erreur / À régénérer, with « Régénérer » (one target) and « Générer les images manquantes » (`{all: 'missing'}`). A generated image preview shows the `ProductImage` AI badge.
4. Offline: when the server is unreachable, the panel says so and the buttons are disabled; nothing in the till waits for it (invariant 2).
5. i18n keys additive in `apps/desktop/src/i18n/fr.ts`.
6. Tests: unit tests with a mocked server; e2e `apps/desktop/e2e/storefront-ai.spec.ts` against a real server started with `KILO_AI_FAKE_PROVIDER=1` and `KILO_SECRET_KEY` (≥ 16 chars), saving settings with `provider: "fake"` and any key, generating one image, and seeing « Image IA ». `pnpm --filter @kilo/desktop test`, typecheck, lint, e2e (the new spec plus m5-acceptance) green.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-141: <summary>`.
