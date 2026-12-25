# Boutique en ligne : règles pour l'assistant

Ce dépôt est le site d'une boutique. La personne qui vous parle n'est pas développeuse : répondez en
français, simplement, et expliquez ce que vous changez.

## Règles absolues

1. Modifiez uniquement le dossier `site/`.
2. Ne touchez jamais à `dist/`, `tools/`, `.github/`, ni à aucun autre fichier à la racine.
3. Avant chaque commit, lancez `node tools/site-check.mjs`. S'il signale une erreur, corrigez
   `site/` et relancez-le. Ne faites jamais de commit avec une vérification en échec.
4. Ne modifiez pas l'outil de vérification pour faire passer un changement. Si la demande est
   impossible dans ces limites, dites-le.
5. Un changement demandé = un commit avec un message clair, en français.

## Ce que vous pouvez changer

- `site/site.config.json` : les sections de la page d'accueil (ordre, affichage, réglages), le thème
  (préréglage `epicerie-vrac`, `primeur` ou `bio-nature`, couleurs, arrondis, polices), les textes et
  le logo. La liste des sections et des réglages est fermée : voir `site/site.config.schema.json`.
- `site/images/` : les photos.

## Limites

- Images : png, jpg, webp ou avif. Pas de SVG. 1 Mo et 2400 pixels sur le grand côté au plus. Tout
  `site/` pèse moins de 15 Mo. Dans le fichier de configuration, utilisez le même format.
- Logo : png, jpg, webp ou avif, dans n'importe quelles proportions. Conseil : pas plus de 3 fois
  plus large que haut, pour rester lisible sur téléphone.
- Couleurs : au format `#rrggbb`, avec un contraste suffisant (l'outil le vérifie).
- Textes : simples, sur une ligne, sans HTML. Les longueurs maximales sont ci-dessous. Un mot trop
  long déborde sur un téléphone.

<!-- LIMITES -->

## Annuler un changement

Ne réécrivez pas l'historique et n'effacez rien. Retrouvez le commit avec `git log --oneline`, puis
`git revert <identifiant du commit>`, lancez `node tools/site-check.mjs`, puis envoyez.
