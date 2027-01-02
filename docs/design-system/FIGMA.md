# Le design system Kilo dans Figma

Un plugin Figma, versionné dans le dépôt, construit un fichier Figma complet et modifiable : variables, styles, composants avec variantes et écrans des trois applications. Les données viennent de `tokens.json`, des stories Storybook et des scénarios d'écrans ([SCREENS.md](SCREENS.md)), jamais de valeurs saisies à la main.

Fichiers : `packages/design-system/figma/`.

## Récupérer le plugin (sans git)

**Le plus simple : l'archive du plugin seul.** Sur la [page du projet](https://github.com/R4ph3rd/kilo), ouvrez l'onglet **Releases** puis, sous la version voulue, **Assets**, et téléchargez `kilo-figma-plugin-<version>.zip`. Décompressez-le dans un dossier que vous gardez : il crée un dossier `kilo-figma-plugin`. Dans Figma Desktop, choisissez le fichier `manifest.json` de ce dossier ; `code.js` et `ui.html` doivent rester à côté de lui. Les versions publiées avant l'ajout de cette archive ne la proposent pas : utilisez alors l'une des méthodes ci-dessous.

### Autres méthodes : télécharger tout le projet

1. Ouvrez la page du projet : <https://github.com/R4ph3rd/kilo>. Si la page est introuvable, le dépôt est privé : connectez-vous à GitHub avec un compte qui y a accès.
2. Au choix :
   - bouton vert **Code**, puis **Download ZIP** : la version en cours de la branche principale ;
   - ou onglet **Releases**, puis, sous la version voulue, **Source code (zip)** : une version publiée. Une version publiée avant l'arrivée du plugin ne le contient pas.
3. Décompressez l'archive dans un dossier que vous gardez (par exemple « Documents/kilo »). Ne laissez pas le fichier à l'intérieur du ZIP.
4. Le fichier à choisir dans Figma est, dans ce dossier : `packages/design-system/figma/plugin/manifest.json`. Les fichiers `code.js` et `ui.html` qui l'accompagnent doivent rester à côté de lui.

Il n'y a rien à installer ni à compiler : les fichiers générés sont dans le dépôt.

## Installer les polices

Le design system utilise **Figtree** et **Bricolage Grotesque** (licence SIL OFL, gratuites). Figma propose en général les deux dans sa liste de polices (catalogue Google Fonts) : dans ce cas, rien à faire.

Sinon, téléchargez-les depuis leur source officielle, Google Fonts :

- <https://fonts.google.com/specimen/Figtree>
- <https://fonts.google.com/specimen/Bricolage+Grotesque>

Sur chaque page, **Get font** puis **Download all**. Décompressez, sélectionnez les fichiers `.ttf` (ceux du dossier `static`, qui contient aussi les versions « SemiCondensed » de Bricolage Grotesque), clic droit puis **Installer**. Redémarrez Figma Desktop.

Les fichiers `.woff2` présents dans le dépôt sont ceux de l'application : Windows et macOS ne les installent pas, ne les utilisez pas ici.

## Lancer le plugin dans Figma Desktop

1. Installez Figma Desktop et connectez-vous. Le navigateur ne permet pas d'importer un plugin local.
2. Dans Figma, créez un **nouveau fichier de design dans vos brouillons** (voir « Limites » pour l'offre gratuite).
3. Menu Figma, Plugins, Développement, **Importer un plugin depuis un manifeste**, puis choisissez le `manifest.json` récupéré ci-dessus. Cette étape ne se fait qu'une fois.
4. Menu Plugins, Développement, **Kilo Design System**.
5. Facultatif : saisissez l'adresse de votre Kilo (par exemple `kilo.example.fr` ou `http://localhost:3000`). Les liens vers Storybook deviennent alors cliquables (`https://kilo.example.fr/storybook/`). Sans adresse, ils restent relatifs (`/storybook/`). Seule une adresse http ou https sans espace est acceptée (sans « http:// » ou « https:// », le nom doit contenir un point ou être `localhost`). Sans ce préfixe, le plugin ajoute `http://` pour `localhost`, `127.x`, `[::1]` et les adresses IP du réseau local (`10.x`, `172.16` à `172.31`, `192.168.x`), et `https://` pour tout le reste. Un port au-dessus de 65535 et un nom avec un point en double ou un tiret au début ou à la fin d'une partie sont refusés : sinon le plugin affiche « Adresse non valide » et ne construit rien. L'adresse est retenue dans le fichier Figma.
6. Cliquez sur **Construire le fichier**. Le journal avance composant par composant. Une barre indique l'avancement. La construction prend plusieurs minutes, davantage avec les écrans. Laissez la fenêtre ouverte. Si elle est interrompue, relancez le plugin dans le même fichier : il reprend au premier flux non terminé. Si des composants restaient à construire, tous les composants et les écrans sont reconstruits, car les instances suivent leurs composants.
7. Le journal se termine par « Terminé : … composants, … écarts distincts (… occurrences) ». Ce sont les mêmes nombres que sur la page « Couverture » : voir « Écarts ».

Le plugin n'utilise pas le réseau.

## Mettre à jour après un changement du design system

1. Dans le dépôt : `pnpm --filter @kilo/design-system figma`. La commande construit Storybook, ouvre les stories dans Chromium et réécrit `figma/kilo-ds.json` et `figma/plugin/code.js`. Chromium doit être disponible pour Playwright (`PW_CHROMIUM_PATH` pour en désigner un autre). Comptez environ 23 minutes au total sur la machine de référence pour les composants et les 665 écrans des trois applications (caisse 455, boutique 188, lanceur 22), dont environ 14 minutes de capture des écrans ; la vérification (`--check`) prend autant, et la CI la fait dans un job `figma` séparé. La génération construit la caisse, la boutique et le serveur ; le port 47610 doit être libre (`KILO_FIGMA_STORE_PORT`).
2. Committez les deux fichiers générés.
3. Dans Figma, relancez le plugin dans le même fichier. Il demande confirmation, puis vide et réutilise les pages qu'il avait créées : n'y rangez rien à vous. Il ne touche pas aux pages qu'il n'a pas créées (exception : une « Page 1 » vide est déplacée après ses pages ; avec l'offre gratuite, elle devient sa troisième page). Les variables et les styles existants sont mis à jour par leur nom.

La CI refuse des fichiers générés périmés : elle les régénère et compare ce qui vient des sources (version, jetons, styles, composants, variantes, textes, icônes, couleurs et liaisons aux jetons), avec `node scripts/package-figma-plugin.mjs --check`. Les dimensions mesurées ne sont pas comparées, car elles varient d'une machine à l'autre. La publication d'une version fait le même contrôle, puis crée l'archive du plugin à partir de fichiers fraîchement générés. Les fichiers contiennent le numéro de version : après un changement de version (`package.json` à la racine), relancez la génération et committez le résultat.

La CI compare aussi l'empreinte des sources (`meta.sources` dans `kilo-ds.json`) : tout changement d'une source, même de dimensions seulement, demande de relancer la génération. Pour les écrans, les sources sont les scénarios et le code des applications (`apps/*/figma`, `apps/*/src`), le serveur (`apps/server/src`) et les paquets dont viennent les données affichées (`packages/core/src`, `packages/db/src`).

L'empreinte ne porte que sur les fichiers suivis par git : un fichier local non suivi ne la change pas. Après avoir créé un fichier source, faites `git add` avant de générer (la commande signale les fichiers non suivis). Sans git (archive ZIP), tous les fichiers des dossiers sources sont lus. Du `package.json` à la racine, seule la `version` compte.

La date inscrite dans les fichiers générés vient des sources et non de l'horloge, pour que deux générations identiques ne produisent aucune différence. C'est la plus récente entre la date (auteur) du dernier commit qui a touché les sources et le jour de modification des sources suivies et modifiées depuis ce commit : générer avant de committer donne ainsi la bonne date. Sur un arbre propre, comme en CI, seul l'historique compte. Deux limites : committer un autre jour que la dernière modification, ou seulement supprimer des fichiers, laisse la date précédente, et la génération suivante ne change alors que la date. `KILO_FIGMA_DATE=AAAA-MM-JJ` la remplace.

Un test (`figma/test/plugin.test.mjs`) échoue si les fichiers générés ne correspondent plus à `tokens.json`, à la liste des composants ou à `code.src.js`. Il ne détecte pas un changement de CSS ou de story (la CI le détecte grâce à l'empreinte des sources) : relancez la commande après tout changement visuel.

Options : `--out <dossier>` écrit les fichiers ailleurs que sur ceux du dépôt, `--apps <dossier>` lit les scénarios ailleurs que dans `apps/`, `--no-screens` omet les écrans, `--allow-screen-failures` génère malgré des scénarios en échec (sinon la commande s'arrête avec leur liste), `--static <dossier>` réutilise un Storybook déjà construit, `--shots <dossier>` enregistre une capture par composant, `--only Button,Dialog` rend quelques composants sans écrire de fichier.

## Ce qui est généré

- **Variables** : collections « Couleurs » (modes Clair et Sombre), « Espacements », « Rayons », « Tailles », « Cibles tactiles », « Typographie », « Points de rupture ». Les descriptions reprennent l'usage de chaque jeton.
- **Styles** : un style de texte par style typographique, un style de couleur par jeton (lié à la variable), les ombres en styles d'effet, une grille par point de rupture.
- **Pages**, dans l'ordre : « Couverture », « Sommaire » (pages, flux, nombre d'écrans, liens), « Journal des versions » (les versions publiées de `CHANGELOG.md`) ; « Couleurs », « Typographie », « Espacements, rayons, tailles », « Icônes et illustrations » ; une page par section de `INDEX.md`, nommée en français (« Composants — Formulaires »…) ; une page par parcours (« Caisse — Vente et retours », « Caisse — Réception et stocks », « Caisse — Étiquettes et prix », « Caisse — Administration et conformité », « Boutique — Parcours client et compte », « Lanceur serveur ») ; « Écarts » (avec les propriétés de variante sans effet) et « Rapport de fidélité » (les chiffres mesurés par « Vérifier » sur ce fichier et les plus grands écarts). Chaque groupe est précédé d'une page vide « ——— FONDATIONS ——— », « COMPOSANTS », « CAISSE », « BOUTIQUE », « LANCEUR SERVEUR », « ANNEXES ».
- **Canevas** : chaque page commence par un en-tête (titre en 96 px, une ligne, version, lien Storybook). Le contenu est posé sur des cartes blanches (fond `surface`, marge 64 px, bord `line`, arrondi `radius-sm`), en colonnes espacées de 160 px. Une carte par composant (description, lien Storybook, grille des variantes avec le nom des propriétés sur les axes, notes d'usage tirées d'`INDEX.md`), une carte par groupe de jetons.
- **Composants** : une carte par composant, avec jusqu'à deux ensembles de variantes.
  - L'ensemble du composant (`Button`) porte les vraies props (`variant`, `size`, `disabled`…), avec leurs noms et leurs valeurs, en matrice complète : toutes les combinaisons existent (jusqu'à 320 ; au-delà, une valeur à la fois). Une prop ou une valeur qui ne dessine rien n'y figure pas, et `defaultChecked` ne double pas `checked`.
  - L'ensemble `… · Exemples` (ou le seul ensemble, quand aucune prop ne dessine) porte les stories qui montrent un autre contenu, sous la propriété `Exemple`, chacune une fois. `Slot` y désigne le contenant vide des conteneurs (voir plus bas).
  - Le choix d'une icône n'est pas une variante : c'est la propriété d'échange d'instance « Icône », complétée par l'interrupteur « Avec icône » quand le composant la masque par défaut (`Button`, `Badge`).
  - La description donne le résumé de l'index et le lien Storybook ; les notes d'usage sont sous les grilles.

Les couleurs, rayons, espacements et textes sont liés aux variables et aux styles quand la valeur rendue est celle d'un jeton (les deux thèmes doivent concorder pour une couleur). Quand un texte ne suit pas un style entier, sa taille, son interligne et sa graisse sont liés un par un aux variables « Typographie » qui ont la même valeur.

## Lire les pages d'écrans

- Une page par **parcours** : Figma ne relie pas deux pages, les flux d'un parcours sont donc empilés sur la même (deux parcours reliés par une transition sont réunis). Chaque flux est une carte blanche (une **section** Figma) : son nom en 96 px, le nombre d'étapes, d'états et de liens, la suite de ses étapes, puis les étapes de gauche à droite à 200 px d'écart, chacune sous son titre, ses états en dessous avec leur titre. Quand le scénario nomme des sous-flux, la carte contient une section par sous-flux.
- Les écrans vont de gauche à droite dans l'ordre du parcours. Leurs états (vide, erreur, hors ligne, boîte de dialogue…) (des étapes consécutives de même titre, ou de même champ `column` du scénario : il sépare deux écrans voisins qui portent le même titre ; `variantOf` range une étape sous celle qu'elle nomme) sont en dessous, les rendus sombres en dernier. Les fenêtres d'une même étape sont côte à côte.
- Nom d'un écran : `page.étape Écran — état`, suivi de ` · Mobile`, ` · Desktop`… quand l'étape a plusieurs fenêtres, et de ` · Sombre`.
- Le panneau des calques liste les écrans dans l'ordre de lecture. Dans un écran, l'arbre suit le HTML, avec des noms parlants.
- Les composants du design system sont des **instances** des variantes de stories de « Composants ». Les écrans n'ajoutent aucune variante aux ensembles : les largeurs et les états qu'ils montrent sont des **stories** (`…Phone`, `…Desktop`). Chaque instance est ajustée par des réglages que Figma garde : taille, remplissage (« Fill ») ou ajustement au contenu (« Hug »), textes, couleurs et contours liés aux variables, espacements d'auto layout, calques masqués, et échange des icônes et des photos, qui sont elles-mêmes des instances à l'intérieur des composants (`Icon`, `CategoryIllustration`, `ProductImage`). `Badge` et `Button` ont en plus une icône masquée, à afficher au besoin. La pastille glissante des contrôles segmentés et des onglets est dessinée comme le fond de l'option choisie.
- **Conteneurs à contenu libre** (`Panel`, `PageLayout`, `SidebarLayout`, `Dialog`, et `DataTable` quand aucune story ne dessine ses colonnes et ses lignes) : ils restent des instances, de leur variante `Exemple=Slot`. Celle-ci porte un calque « Slot / contenu » que le plugin remplace (échange d'instance) par un composant local `<écran> / contenu`. Ces composants sont rangés dans la section masquée « Contenus locaux » de la page : pour modifier le contenu d'un écran, ouvrez son composant (un même contenu est partagé par les écrans qui le montrent). Leurs couleurs, bordures et rayons sont réglés sur l'instance ; leur disposition intérieure est celle du composant local.
- Quand aucun réglage ne peut exprimer la différence (calques qu'aucune story ne dessine, autre disposition à cette largeur, taille d'un calque interne), l'élément reste un **cadre**, dont le contenu est fait d'instances quand c'est possible. Il est listé sur « Écarts » (`screen-unmatched`) avec sa raison. Les composants bâtis sur un autre apparaissent comme celui-ci (`DlcBadge` et `ReasonTag` en `Badge`, `DateTimeField` et `TimeField` en `TextField`). Les primitives de mise en page (`Stack`, `Inline`, `Grid`) non reconnues restent des cadres sans être listées.
- **Prototype** : en mode présentation, un point de départ par flux (et par fenêtre quand il y en a deux) ; un clic sur l'élément que le parcours actionne mène à l'étape suivante. Quand aucun calque ne correspond à cet élément (bouton à l'intérieur d'une instance, plusieurs transitions dans un même calque), un calque transparent « Zone cliquable » est posé à sa place sur l'écran. Une boîte de dialogue ou un volet s'ouvre en superposition. Deux transitions exactement au même endroit ne peuvent pas être posées toutes les deux : la page « Écarts » les liste (`screen-link`). Une transition qui resterait entre deux pages porterait un renvoi « → Suite : page / écran » (aucune aujourd'hui).
- **Retour, Fermer, Annuler** : le lien mène à l'écran que le scénario désigne (*Navigate to*). *Back* (revenir à l'écran précédent) n'est posé que lorsque la cible dépend vraiment de l'historique, c'est-à-dire quand plusieurs écrans différents, dont la cible désignée, mènent à celui qu'on ferme. Dans un dialogue qu'un autre état du même dialogue ouvre, on garde la cible désignée.
- **Parcours** : `node packages/design-system/figma/flows.mjs` donne par flux les étapes, les états, les liens et les étapes sans transition, sans navigateur. La génération s'arrête si un écran ou une transition d'un inventaire (`docs/design-system/screens/*.md`) n'a pas d'écran. Dans un scénario, `next` est `{ stepId, click, back? }` ou une liste ; un flux nouveau est à ranger dans `JOURNEYS` (`figma/lib/screens/plan.mjs`).

Le numéro d'étape suit l'ordre des étapes dans le scénario.

## Ajouter un état d'écran

Quand « Écarts » liste un `screen-unmatched`, ajoutez au composant une story qui dessine cet état : un vrai état, aux props existantes. Pour la boutique, qui change de mise en page avec la fenêtre, utilisez `phone(largeur)` ou `desk(largeur)` (`src/storefront/screenStates.ts`) : ils fixent la largeur du composant et la fenêtre de la story.

## Vérifier la fidélité

Le plugin compare ce que Figma a réellement disposé avec ce que Chromium a dessiné.

- **Après une construction**, la vérification se lance seule. Sur un fichier déjà construit, ouvrez le plugin et cliquez sur **Vérifier** : rien n'est modifié.
- Le journal donne, pour les composants puis les écrans : les boîtes à plus de 1 px, les chevauchements et les débordements absents de la capture, les grilles au mauvais nombre de rangées et les textes ou pictogrammes absents, puis le nombre d’écrans qui ont une boîte à plus de 1 px, et à plus de 64 px.
- **Copier le rapport** ou **Télécharger le rapport** donne `kilo-figma-fidelity-<version>.json` : les totaux par composant et par flux, et les 100 pires écarts (emplacement dans le fichier, boîte attendue et boîte obtenue `[x, y, largeur, hauteur]`, relatives au parent). C'est ce fichier qu'il faut envoyer quand quelque chose est mal disposé.
- Dans un vrai Figma, les textes sont mesurés avec les polices installées : quelques écarts d'un texte de largeur différente sont attendus.

Sans Figma, `node packages/design-system/figma/lib/fidelity.mjs [--components] [--data <kilo-ds.json>] [--json <sortie>]` fait le même rapport avec l'émulateur (`figma/lib/autolayout.mjs`), sur lequel le vrai code du plugin s'exécute. Les tests le lancent sur un extrait des composants (`figma/test/fixtures/fidelity.json`) et, une fois les données régénérées, sur tous les composants. `figma/lib/audit.mjs` contrôle les variantes : combinaisons uniques, noms et ordre des propriétés, aucune propriété sans effet.

Mesures sur les données livrées, avec l'émulateur (K-DSY-063) :

| Mesure | Résultat |
| --- | --- |
| Composants | 98, dont 5 boîtes sur 23 668 à plus de 1 px, 0 chevauchement, 1 débordement |
| Écrans | 665, dont 436 boîtes sur 75 717 (0,58 %) à plus de 1 px, 0 chevauchement, 6 débordements |
| Écrans avec au moins une boîte à plus de 1 px | 287 sur 665, dont 6 à plus de 64 px |
| Éléments non reconnus | 380 |
| Liens de prototype | 464 (400 *Navigate to*, 57 superpositions, 7 *Back*), dont 246 sur une zone cliquable, 0 entre deux pages |
| Pages | 33 |

- **Composants** : trois prix de `ProductCard` (chiffres tabulaires de Chromium, que l'API de Figma ne sait pas activer) et un débordement d'un pixel dans `RepackLabel`.
- **Écrans** : dans les conteneurs, les calques sont comparés un à un ; un texte aligné à gauche, dimensionné à ses lettres, peut être plus étroit que le bloc qui le portait dans le navigateur, jusqu'à la moitié de sa largeur.
- **Éléments non reconnus** : dessinés en calques ordinaires, fidèles à la capture, au lieu d'une instance. Surtout des paragraphes passés à la ligne qu'une instance ne sait pas reproduire.

**Limite de ces chiffres** : l'émulateur reprend les dimensions des textes mesurées par Chromium. Il ne peut donc pas voir les retours à la ligne que les polices de Figma changeraient : ces chiffres ne prédisent pas le résultat dans un vrai Figma. La mesure réelle est « Vérifier », lancé dans Figma.

**Navigateur des données livrées** : générez-les avec le Chromium que Playwright installe (`pnpm exec playwright install chromium`, celui de la CI), sans `PW_CHROMIUM_PATH`. Un autre Chromium mesure les textes autrement : les dimensions changent, ce que la vérification de la CI tolère, mais pas le contenu (variantes, calques peints).

Pour travailler sur la conversion sans relancer Chromium : `KILO_FIGMA_CACHE=<dossier>` garde ce que le navigateur a rendu (`figma/generate.mjs`). Videz le dossier après un changement de stories, d'applications ou de `serialize.mjs`.

## Écarts

Un écart est une valeur sans jeton, gardée telle quelle. Le total compte chaque occurrence dans les rendus (« occurrences ») et chaque valeur différente (« distincts »). La page de couverture les donne par sorte (typographie, épaisseur de trait, espacement, rayon, couleur, ombre), avec une explication, puis la liste. Le détail complet est dans `ecarts` et `totals` (`kilo-ds.json`). Pour la typographie, chaque ligne nomme le style le plus proche.

## Limites connues

- **Offre gratuite (Starter)** : un seul mode par collection. Le plugin crée alors une seconde collection « Couleurs (Sombre) » et les composants restent en clair. Le nombre de pages est limité à 3 : le plugin crée alors « Couverture & fondations » (avec le sommaire, le journal, les écarts et le rapport), « Composants » et « Écrans » (une section par flux, mêmes noms et même ordre). Sans pages de séparation, un bandeau de titre (FONDATIONS, COMPOSANTS, CAISSE…) ouvre chaque partie. L'offre Professional est nécessaire pour une page par flux. S'il n'y a aucune page disponible, il s'arrête avec un message avant d'écrire quoi que ce soit.
- **Polices** : une police absente est remplacée et signalée dans le journal. Bricolage Grotesque n'a pas d'italique : les titres en italique de la boutique apparaissent droits dans Figma (le navigateur les incline lui-même). Les chiffres tabulaires et la version semi-condensée de Bricolage Grotesque peuvent manquer selon la version installée : certaines largeurs de texte diffèrent alors de Storybook.
- **Photos** : remplacées par un cadre gris nommé « photo : … ».
- **Traits** : les bordures de 1,5 px sont reprises à 1,5 px. Les traits n'ont pas de jeton d'épaisseur.
- **États non rendus** : survol, pression, focus et animations ne sont pas capturés. Les cases à cocher sont dessinées à partir du rendu HTML.
- **Mise en page** : l'auto layout n'est posé que lorsqu'il reproduit les positions à 1 px près. Sinon les calques sont placés en absolu. Une grille devient un auto layout à retour à la ligne dont la largeur utile donne les colonnes du navigateur (le padding de droite peut alors différer de celui du CSS) ; quand aucune largeur n'y suffit, chaque rangée est un cadre « Rangée n ».
- **Bordures de 1,5 px** : Chromium les dessine à 1 px. La capture lui fait garder la place d'1,5 px, comme Figma : les positions sont celles de Figma, à un demi-pixel par bord de celles de Storybook.
- **Texte d'un champ** : il a la largeur du champ et n'est pas renvoyé à la ligne.
- **Dimensions** : chaque variante a la taille de son contenu. Les pages et bandeaux plein écran gardent la largeur de la fenêtre (viewport) de leur story, 1024 px par défaut, les variantes `block` ou `fullWidth` une colonne de 360 px.
- **Instances** : une reconstruction remplace les ensembles de composants. Les instances placées ailleurs dans votre fichier ne sont pas rattachées aux nouveaux. Pour des maquettes durables, publiez la bibliothèque dans un fichier séparé et ne la reconstruisez pas sur un fichier de maquettes.
- **Thème sombre** : il est porté par les variables. Les valeurs hors jeton gardent leur couleur claire.

- **Champs de date natifs** : Chromium les écrit dans la langue du navigateur, que le générateur fixe en `fr_FR` par les variables d'environnement. Sous Linux (dont la CI) ils sont en français ; sous Windows et macOS, ils suivent la langue du système.
- **Écrans** : les transformations CSS (rotation) ne sont pas reprises. Un écran avec une boîte de dialogue est coupé à la taille de la fenêtre. Le défilement interne d'une zone n'est pas déroulé, une page qui défile est rendue en entier. L'ordre d'empilement suit le HTML, pas `z-index`.
- **Taille** : au-delà d'environ 15 Mo, les écrans sont répartis dans des fichiers `screens-N.html` à côté de `code.js`, que le plugin charge l'un après l'autre (le `manifest.json` généré les liste). Gardez tous les fichiers du dossier.
- Le plugin est testé contre une imitation de l'API de Figma qui émule son auto layout ; seul « Vérifier », dans Figma, mesure le produit réel. Un réglage d'instance que Figma refuserait (notamment la taille d'une icône ou d'une photo imbriquée) est compté et signalé à la fin du journal, et la construction continue.
