# Écrans Kilo dans Figma

Index de l'inventaire des écrans, flux par flux. Chaque fichier suit l'ordre du parcours : c'est l'ordre des pages et des étapes dans Figma.

| Application | Inventaire | Scénarios | Pages Figma |
| --- | --- | --- | --- |
| Caisse | [screens/desktop.md](screens/desktop.md) | `apps/desktop/figma/scenarios.mjs` | à partir de `10 Caisse` |
| Boutique | [screens/store.md](screens/store.md) | `apps/store/figma/scenarios.mjs` | à partir de `30 Boutique` |
| Lanceur serveur | [screens/launcher.md](screens/launcher.md) | `apps/server-launcher/figma/scenarios.mjs` | `40 Lanceur serveur` |

Structure des pages, nommage, prototype et génération : [FIGMA.md](FIGMA.md). Contrat des scénarios : [plan](../plans/figma-screens/plan.md).

## Écrire un scénario

- Fenêtres : `Till` 1280×800, `Tablet` 1024×768, `Mobile` 390×844, `Desktop` 1440×900, `Window` 960×640, données par leur nom ou par `{ name, width, height }`.
- `go(page, ctx)` part d'une page vide : il ouvre lui-même l'application. Il remet à zéro ce dont il dépend (routes, cookies, stockage) et fige l'horloge au 15 juin 2026 à 09 h 30 (Europe/Paris). Le générateur installe aussi cette heure avant `go`, qui peut la réinstaller ou la mettre en pause. `ctx` reprend tout ce que `start` a renvoyé, plus `context`, `viewport`, `viewportName`, `flow`, `step` et `fixedTime`.
- Chaque étape et chaque fenêtre ont un contexte de navigateur neuf, quatre à la fois (`KILO_FIGMA_JOBS`). L'application est démarrée une seule fois : si un état gardé par le serveur l'exige, `app.parallel: 1` enchaîne les étapes une à une.
- Seul `localhost` est accessible. Pas d'identifiant ni d'heure aléatoire à l'écran.
- Des étapes consécutives de même `title` sont les états d'un même écran : la première est sur la ligne principale, les autres en dessous.
- `next.stepId` désigne une étape du même flux, `flux/étape`, ou un identifiant unique dans l'application.
- L'ordre d'un flux (`order`) est son numéro de page quand il est au moins égal au premier numéro de l'application (10, 30, 40), sinon les pages sont numérotées à la suite.
- Deux champs facultatifs : `section` (nom du sous-flux, par défaut un seul par flux) et `variantOf` (id de l'étape dont c'est une variante).
