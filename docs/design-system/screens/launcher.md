# Écrans du lanceur serveur (`apps/server-launcher`)

Inventaire des états de la fenêtre « Kilo Serveur ». Il reprend
`apps/server-launcher/figma/scenarios.mjs`, qui fait foi (test de couverture :
`node --test apps/server-launcher/figma/coverage.test.mjs`).

Format : **Window** 960×640. Thème : clair seulement. Les données viennent de `src/mock.ts`
(états setup, running, error-port, error-db) ; les autres erreurs suivent les codes de
`src/model.ts`. Un pont Tauri de test (`figma/drive.mjs`) remplace `window.__TAURI__`.

Tableaux réécrits par `node apps/store/figma/inventory.mjs`. Colonne « Suite » : les écrans
suivants, puis les retours (Retour, Fermer, Annuler), puis l’écran dont la ligne est un état.

## 40 Lanceur serveur — Lanceur serveur

| N° | Écran — état | Id | Source (`apps/server-launcher/src/`) | Suite |
| --- | --- | --- | --- | --- |
| 40.01 | Kilo Serveur — arrêté | `launcher.stopped` | App.tsx | `launcher.starting` |
| 40.02 | Kilo Serveur — arrêté, port invalide | `launcher.invalidPort` | App.tsx | état de 40.01 |
| 40.03 | Kilo Serveur — démarrage | `launcher.starting` | App.tsx | `launcher.setup` |
| 40.04 | Kilo Serveur — installation à terminer, code masqué | `launcher.setup` | App.tsx, CopyRow.tsx, SetupToken.tsx | `launcher.tokenShown`, `launcher.addressCopied` |
| 40.05 | Kilo Serveur — installation à terminer, code affiché | `launcher.tokenShown` | App.tsx, CopyRow.tsx, SetupToken.tsx | `launcher.tokenCopied` |
| 40.06 | Kilo Serveur — code d’installation copié | `launcher.tokenCopied` | App.tsx, CopyRow.tsx, SetupToken.tsx | `launcher.running` |
| 40.07 | Kilo Serveur — adresse copiée | `launcher.addressCopied` | App.tsx, CopyRow.tsx, SetupToken.tsx | retour : `launcher.setup` |
| 40.08 | Kilo Serveur — copie impossible | `launcher.copyFailed` | App.tsx, CopyRow.tsx, SetupToken.tsx | état de 40.07 |
| 40.09 | Kilo Serveur — en service | `launcher.running` | App.tsx, CopyRow.tsx | `launcher.closeConfirm` ; retour : `launcher.stopped` |
| 40.10 | Kilo Serveur — en service, plusieurs adresses | `launcher.runningSeveralAddresses` | App.tsx, CopyRow.tsx | état de 40.09 |
| 40.11 | Kilo Serveur — en service, sans réseau local | `launcher.runningLocalOnly` | App.tsx, CopyRow.tsx | `launcher.stopped` ; état de 40.09 |
| 40.12 | Kilo Serveur — fermeture demandée (dialogue) | `launcher.closeConfirm` | App.tsx, CopyRow.tsx | `launcher.running` |
| 40.13 | Kilo Serveur — en service, messages du serveur (détails ouverts) | `launcher.runningWithMessages` | App.tsx, CopyRow.tsx | état de 40.09 |
| 40.14 | Kilo Serveur — port déjà occupé | `launcher.errorPort` | App.tsx | `launcher.starting` ; état de 40.03 |
| 40.15 | Kilo Serveur — PostgreSQL introuvable | `launcher.errorPostgres` | App.tsx | état de 40.03 |
| 40.16 | Kilo Serveur — erreur, détails ouverts | `launcher.errorDetails` | App.tsx | état de 40.15 |
| 40.17 | Kilo Serveur — base de données introuvable | `launcher.errorDbMissing` | App.tsx | `launcher.reinstallConfirm` ; état de 40.03 |
| 40.18 | Kilo Serveur — compte Kilo refusé | `launcher.errorPgLogin` | App.tsx | `launcher.reinstallConfirm` ; état de 40.03 |
| 40.19 | Kilo Serveur — réinstallation (dialogue) | `launcher.reinstallConfirm` | App.tsx | `launcher.starting` ; retour : `launcher.errorDbMissing` ; état de 40.17 |
| 40.20 | Kilo Serveur — démarrage impossible, détails vides | `launcher.errorStart` | App.tsx | état de 40.03 |
| 40.21 | Kilo Serveur — arrêt inattendu | `launcher.errorExited` | App.tsx | état de 40.09 |
| 40.22 | Kilo Serveur — autre erreur, avec code | `launcher.errorGeneric` | App.tsx | état de 40.03 |

## États non distincts

- « Arrêté » après « Arrêter le serveur » : identique à `launcher.stopped`.
- « Réinstaller » confirmé : identique à `launcher.starting`, puis `launcher.setup`.
- La demande de fermeture vient du cadre de la fenêtre : `closeConfirm` n'a pas de lien cliquable
  entrant dans le prototype.
