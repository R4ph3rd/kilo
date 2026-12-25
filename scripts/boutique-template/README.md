# Votre boutique en ligne

Ce dépôt contient le site de votre boutique. Vous pouvez changer les sections, les couleurs, les
polices, les textes et les photos, sans écrire de code.

## Contenu

- `site/` : tout ce que vous pouvez modifier.
- `dist/`, `tools/`, `.github/` : le fonctionnement du site. N'y touchez pas.

## Mettre le site en ligne (une seule fois)

1. Créez un dépôt sur GitHub et envoyez-y ce dossier, sur la branche `main`.
2. Dans le dépôt, ouvrez Settings, puis Pages, et choisissez « GitHub Actions » comme source.
3. Ouvrez l'onglet Actions, choisissez « Pages » puis « Run workflow ». L'adresse du site s'affiche
   à la fin.

Sans autre réglage, le site s'affiche en mode démonstration, avec un catalogue d'exemple.

## Relier le site à votre serveur Kilo

Dans Settings, puis Secrets and variables, puis Actions, onglet Variables, créez `KILO_API_URL` avec
l'adresse de votre serveur, en `https://`. Relancez ensuite « Pages ». Le serveur doit être
accessible depuis Internet et autoriser l'adresse de votre site.

## Changer le site avec un assistant

Ouvrez ce dossier avec un assistant capable de modifier des fichiers. Il lit `AGENTS.md` (ou
`CLAUDE.md`) qui contient les règles. Demandez par exemple : « Mets les coups de cœur en haut de la
page » ou « Passe au thème primeur ».

Des demandes toutes prêtes, pas à pas, sont dans `PROMPTS.md`.

## Voir le site sur votre ordinateur

    node tools/assemble.mjs
    node tools/preview.mjs

Ouvrez ensuite l'adresse affichée. Arrêtez avec Ctrl+C.

## Vérifier avant d'envoyer

Avec Node.js 20 ou plus, sans rien installer :

    node tools/site-check.mjs

GitHub refait cette vérification à chaque envoi et signale aussi tout changement hors de `site/`.

## Annuler un changement

    git log --oneline
    git revert <identifiant du commit>

Envoyez ensuite ce nouveau commit : le site revient à son état précédent.
