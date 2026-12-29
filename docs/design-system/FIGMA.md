# Le design system Kilo dans Figma

Un plugin Figma, versionné dans le dépôt, construit un fichier Figma complet et modifiable à partir du design system : variables, styles, pages et composants avec variantes. Les données viennent de `tokens.json` et des stories Storybook, jamais de valeurs saisies à la main.

Fichiers : `packages/design-system/figma/`.

## Lancer le plugin dans Figma Desktop

1. Installez Figma Desktop et connectez-vous. Le navigateur ne permet pas d'importer un plugin local.
2. Installez les polices **Figtree** et **Bricolage Grotesque** si Figma ne les propose pas déjà (toutes deux sont sur Google Fonts, les fichiers sont aussi dans `packages/design-system/src/fonts/`).
3. Récupérez le dépôt à jour sur votre ordinateur.
4. Dans Figma, créez un **nouveau fichier de design dans vos brouillons** (voir « Limites » pour l'offre gratuite).
5. Menu Figma, Plugins, Développement, **Importer un plugin depuis un manifeste**, puis choisissez `packages/design-system/figma/plugin/manifest.json`. Cette étape ne se fait qu'une fois.
6. Menu Plugins, Développement, **Kilo Design System**.
7. Cliquez sur **Construire le fichier**. Le journal avance composant par composant. La construction peut durer quelques minutes. Laissez la fenêtre ouverte.
8. Le journal se termine par « Terminé : … composants, … valeurs non liées ».

Le plugin n'utilise pas le réseau.

## Mettre à jour après un changement du design system

1. Dans le dépôt : `pnpm --filter @kilo/design-system figma`. La commande construit Storybook, ouvre les stories dans Chromium et réécrit `figma/kilo-ds.json` et `figma/plugin/code.js`. Chromium doit être disponible pour Playwright (`PW_CHROMIUM_PATH` pour en désigner un autre). Comptez quelques minutes.
2. Committez les deux fichiers générés.
3. Dans Figma, relancez le plugin dans le même fichier. Il demande confirmation avant de remplacer les pages qu'il avait créées. Il ne supprime jamais une page qu'il n'a pas créée. Les variables et les styles existants sont mis à jour par leur nom.

Un test (`figma/test/plugin.test.mjs`) échoue si les fichiers générés ne correspondent plus à `tokens.json`, à la liste des composants ou à `code.src.js`. Il ne détecte pas un changement de CSS ou de story : relancez la commande après tout changement visuel.

Options : `--static <dossier>` réutilise un Storybook déjà construit, `--shots <dossier>` enregistre une capture par composant, `--only Button,Dialog` rend quelques composants sans écrire de fichier.

## Ce qui est généré

- **Variables** : collections « Couleurs » (modes Clair et Sombre), « Espacements », « Rayons », « Tailles », « Cibles tactiles », « Typographie », « Points de rupture ». Les descriptions reprennent l'usage de chaque jeton.
- **Styles** : un style de texte par style typographique, un style de couleur par jeton (lié à la variable), les ombres en styles d'effet, une grille par point de rupture.
- **Pages** : « Couverture » (version, date, lien `/storybook/`, liste des écarts), « Tokens », puis une page par section de `INDEX.md`.
- **Composants** : un ensemble de variantes par composant exporté. La propriété `story` reprend les stories. Les autres propriétés portent le nom et les valeurs des props (`variant`, `size`, `stock`, `disabled`…). Seule la première story est croisée avec chaque valeur, une prop à la fois : toutes les combinaisons n'existent pas. La description donne le résumé de l'index et le lien Storybook.

Les couleurs, rayons, espacements et textes sont liés aux variables et aux styles quand la valeur rendue est celle d'un jeton (les deux thèmes doivent concorder pour une couleur). Les autres valeurs sont gardées telles quelles et listées dans `ecarts` (`kilo-ds.json` et page de couverture).

## Limites connues

- **Offre gratuite (Starter)** : un seul mode par collection. Le plugin crée alors une seconde collection « Couleurs (Sombre) » et les composants restent en clair. Dans une équipe, le nombre de pages est limité à 3 : travaillez dans vos brouillons, sinon les pages sont regroupées.
- **Polices** : une police absente est remplacée et signalée dans le journal. Les chiffres tabulaires et la version semi-condensée de Bricolage Grotesque peuvent manquer selon la version installée : certaines largeurs de texte diffèrent alors de Storybook.
- **Photos** : remplacées par un cadre gris nommé « photo : … ».
- **États non rendus** : survol, pression, focus et animations ne sont pas capturés. Les cases à cocher sont dessinées à partir du rendu HTML.
- **Mise en page** : l'auto layout n'est posé que lorsqu'il reproduit exactement les positions. Sinon les calques sont placés en absolu.
- **Instances** : une reconstruction remplace les ensembles de composants. Les instances placées ailleurs dans votre fichier ne sont pas rattachées aux nouveaux. Pour des maquettes durables, publiez la bibliothèque dans un fichier séparé et ne la reconstruisez pas sur un fichier de maquettes.
- **Thème sombre** : il est porté par les variables. Les valeurs hors jeton gardent leur couleur claire.
