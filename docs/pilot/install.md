# Installer le serveur du magasin (pilote Kilo)

Public : la personne qui accompagne le pilote et installe le serveur dans le magasin. Les commandes sont à lancer
telles quelles. Le texte des écrans est cité entre guillemets français (« ... »).

Pour l'exploitation quotidienne, voir [runbook.md](runbook.md). Les points fiscaux et de sécurité encore à décider
sont dans [../plans/post-mvp-checklist.md](../plans/post-mvp-checklist.md). Ceux qui concernent l'installation
(M5-2 et M5-3) sont signalés ici par **Décision provisoire**.

## Installer le serveur avec Kilo Serveur (recommandé)

Kilo Serveur est une application de bureau pour Windows et macOS. Elle lance le serveur du magasin sans ligne de
commande : pas de terminal, pas de `pnpm`, pas de Node.js à installer. Elle contient son propre Node.js. PostgreSQL
reste une installation séparée (étape 1).

1. **Installer PostgreSQL** (14 ou plus récent ; testé avec la version 16) depuis
   [postgresql.org/download](https://www.postgresql.org/download/). Noter le mot de passe du compte `postgres` choisi
   pendant l'installation : il sert une seule fois, à l'installateur de Kilo.
2. **Télécharger Kilo Serveur** sur la page des versions, **https://github.com/R4ph3rd/kilo/releases** (ouvrir la version
   « Kilo 0.0.3 (pilote) ») :

   | Système | Fichier à télécharger |
   | --- | --- |
   | Windows | `kilo-serveur-0.0.3-windows-setup.exe` (ou `kilo-serveur-0.0.3-windows.msi`) |
   | macOS, Apple Silicon (M1 et plus récent) | `kilo-serveur-0.0.3-macos-arm64.dmg` |
   | macOS, Intel | `kilo-serveur-0.0.3-macos-x64.dmg` |

   Vérifier l'empreinte du fichier avec `SHA256SUMS`, comme indiqué dans la section « Installation manuelle (avancé) ».

3. **Ouvrir le programme**, avec les avertissements prévus pour un programme non signé (**Décision provisoire, M6-1**) :
   - **Windows** : SmartScreen affiche « Windows a protégé votre ordinateur ». Cliquer sur « Informations
     complémentaires », puis sur « Exécuter quand même ».
   - **macOS** : ouvrir le fichier `.dmg`, glisser « Kilo Serveur » dans Applications. Puis, dans Applications, faire
     un clic droit (ou Ctrl-clic) sur « Kilo Serveur » et choisir **Ouvrir**, puis confirmer.
4. **Laisser la fenêtre de Kilo Serveur ouverte.** Le serveur démarre tout seul à l'ouverture de la fenêtre (le bouton
   « Démarrer le serveur » ne sert qu'après un arrêt). La fenêtre affiche l'état du serveur, les adresses du réseau du
   magasin et le code d'installation (un seul code, pas de jeton), avec son bouton de copie. Si le pare-feu demande
   l'autorisation, cocher « Réseaux privés » (voir « Pare-feu Windows » plus bas).

   **Règle d'usage du serveur du magasin.** Le serveur tourne tant que la fenêtre de Kilo Serveur est ouverte. Le bouton
   « Arrêter le serveur » l'arrête tout de suite, sans confirmation. Fermer la fenêtre pendant que le serveur tourne
   affiche « Arrêter le serveur et quitter ? » ; une fois confirmé, le serveur s'arrête proprement. Dans les deux cas,
   les caisses continuent de vendre hors ligne et se synchronisent au retour du serveur. Kilo Serveur ne se lance pas à
   l'ouverture de session (**Décision provisoire, M7-7**) : après chaque redémarrage de l'ordinateur, rouvrir Kilo
   Serveur ; le serveur démarre alors tout seul.
5. **Copier l'adresse et le code d'installation** dans l'application Kilo : sur un poste du magasin, écran « Premier
   démarrage », touche **« Installer le serveur du magasin »**. Coller l'adresse dans « Adresse du serveur » (sur le
   poste qui fait tourner Kilo Serveur, `http://localhost:3000` convient ; sur les autres postes, l'adresse réseau
   affichée par Kilo Serveur) et le code dans « Code d'installation ».
6. Continuer l'installateur avec les étapes 2 à 7 du paragraphe 6 (base de données, vérifications, comptes,
   récapitulatif, installation). Noter les secrets affichés à la fin, comme au paragraphe 9.


## Installation manuelle (avancé)

Les paragraphes qui suivent décrivent l'installation en ligne de commande, à partir du paquet `kilo-server` (archive
`.zip` ou `.tar.gz`) ou des sources. Ils servent aux installations sans Kilo Serveur (par exemple Linux) et aux
diagnostics.

## 1. Ce que fait le serveur, et ce qu'il ne fait pas

Chaque caisse garde toutes ses données sur son poste et vend sans réseau. Le serveur du magasin garde la copie de
toutes les caisses, les synchronise entre elles et sert de sauvegarde. Si le serveur est arrêté, les ventes
continuent ; elles se synchronisent au retour du serveur. Il faut tout de même l'installer une fois avant de
brancher la première caisse.

## 2. Prérequis

| Élément | Minimum | Remarque |
| --- | --- | --- |
| Machine du serveur | Linux ou macOS, toujours allumée aux heures d'ouverture, joignable par les caisses sur le réseau du magasin | Un PC de bureau suffit. `pnpm start` et les commandes de sauvegarde n'utilisent plus de syntaxe de shell Unix. |
| PostgreSQL | 14 ou plus récent | Testé ici avec la version 16. L'installateur refuse une version plus ancienne. |
| Node.js | 22 ou plus récent | `node -v` doit afficher `v22` ou plus. |
| pnpm | celui du dépôt (10.x) | `corepack enable` suffit, ou `npm install -g pnpm`. |
| Compte administrateur PostgreSQL | superutilisateur (souvent `postgres`) | Utilisé une seule fois par l'installateur, jamais enregistré. |
| Port | 3000 libre (ou un autre, au choix) | Un pare-feu doit laisser passer ce port depuis les caisses. |

Aucune caisse n'a besoin d'Internet pour vendre. Internet n'est nécessaire que pour installer les programmes et,
si le magasin le souhaite, pour joindre le serveur depuis l'extérieur.

## 2 bis. Télécharger Kilo

Les programmes de chaque version sont publiés sur la page des versions :
**https://github.com/R4ph3rd/kilo/releases** (ouvrir la version « Kilo 0.0.3 (pilote) »). Chaque version comprend :

| Fichier | Contenu |
| --- | --- |
| `kilo-0.0.3-windows-setup.exe` | Installateur Windows (caisses) |
| `kilo-0.0.3-windows.msi` | Installateur Windows au format MSI |
| `kilo-0.0.3-web.zip` | Application web, à servir depuis la racine d'un serveur HTTP (voir ci-dessous) |
| `kilo-0.0.3-android-debug.apk` | Application Android (APK de débogage) |
| `kilo-0.0.3-ios-simulator.zip` | Application iOS, pour le simulateur Xcode uniquement |
| `kilo-server-0.0.3.tar.gz` ou `kilo-server-0.0.3.zip` | Serveur du magasin, autonome (paragraphe 3) |
| `SHA256SUMS` | Empreintes SHA-256 de tous les fichiers ci-dessus |

**Vérifier l'empreinte** de chaque fichier téléchargé avant de l'installer. Sous Windows (invite de commandes), comparer
le résultat de :

```text
certutil -hashfile kilo-0.0.3-windows-setup.exe SHA256
```

à la ligne du même fichier dans `SHA256SUMS`. Sous Linux ou macOS, placer les fichiers et `SHA256SUMS` dans le même dossier, puis :

```bash
# Linux : vérifie les fichiers présents et ignore les absents
sha256sum -c SHA256SUMS --ignore-missing
# macOS : vérifie un seul fichier téléchargé (répéter pour chaque fichier téléchargé)
grep ' kilo-0.0.3-windows-setup.exe$' SHA256SUMS | shasum -a 256 -c -
# kilo-0.0.3-windows-setup.exe: OK
```

Sous macOS, ne pas utiliser `shasum -a 256 -c SHA256SUMS` tant que tous les fichiers ne sont pas téléchargés : il
affiche « FAILED open or read » pour chaque fichier absent du dossier. La commande `grep` ci-dessus convient à toutes
les versions de macOS ; remplacer le nom de fichier par celui que vous avez téléchargé.

Une ligne « FAILED open or read » signifie que le fichier est absent du dossier. Une ligne « FAILED » sans cette
mention signifie que le fichier est incomplet ou modifié : le télécharger à nouveau.

Application web : décompresser `kilo-0.0.3-web.zip`, puis servir le dossier obtenu à la racine d'un serveur HTTP (n'importe
quel serveur de fichiers statiques, par exemple `npx serve .` ou `python3 -m http.server`). Ne pas ouvrir `index.html` par
double-clic : l'application ne fonctionne pas depuis `file://`.

L'application web chiffre les événements avec la cryptographie du navigateur (chaînage et signature). Les navigateurs
n'autorisent cette cryptographie qu'en HTTPS ou sur `localhost`. Une caisse qui ouvre l'application depuis un autre
poste par `http://<adresse IP>:<port>` ne peut donc **pas enregistrer de vente** : elle échoue sans perdre de données.
Deux solutions :

- ouvrir l'application sur le poste qui la sert, à l'adresse `http://localhost:<port>` ;
- ou la servir derrière HTTPS (reverse proxy, voir le paragraphe 11 « Reverse proxy »), puis ajouter son origine à
  `KILO_ALLOWED_ORIGINS` (paragraphe 10).

Pour les caisses, préférer le programme Windows (`kilo-0.0.3-windows-setup.exe`), qui n'a pas cette contrainte.

**Décision provisoire (M6-3).** Le paquet web ne contient pas de serveur HTTPS : le HTTPS est assuré par un reverse proxy
fourni par le magasin ou son prestataire.

**Décision provisoire (M6-1), builds non signés.** Les programmes ne sont pas signés par un éditeur. Le système les
signale :

- **Windows** : SmartScreen affiche « Windows a protégé votre ordinateur ». Cliquer sur « Informations
  complémentaires », puis sur « Exécuter quand même ».
- **Android** : autoriser l'installation depuis « sources inconnues » pour le navigateur ou le gestionnaire de
  fichiers utilisé, puis installer l'APK de débogage.
- **iOS** : le fichier ne s'exécute que dans le simulateur Xcode. Il ne s'installe pas sur un iPhone ou un iPad.

**Décision provisoire (M6-2), mises à jour manuelles.** Kilo ne se met pas à jour seul, ni l'application ni le
serveur. Pour passer à une nouvelle version, télécharger ses fichiers sur la page des versions et les installer
à la main.

**Serveur.** Le paquet `kilo-server-0.0.3` est autonome :

1. Décompresser l'archive. Le dossier `kilo-server-0.0.3` contient tout le nécessaire, dont un `README.txt`.
2. Vérifier que Node.js 22 ou plus récent est installé : `node -v` doit afficher `v22` ou plus.
3. Lancer le serveur depuis ce dossier : `./start.sh` sous Linux ou macOS, double-clic sur `start.cmd` (ou
   `start.cmd` dans un terminal) sous Windows.
4. Continuer au paragraphe 5 (mode installation). Les commandes de sauvegarde, de restauration, d'appairage et de
   vérification s'écrivent alors `node dist/<commande>.js` au lieu de `pnpm --filter @kilo/server <commande>` (liste
   au paragraphe 3).

Construire le serveur depuis les sources (paragraphe 3) reste possible.

## 3. Récupérer et construire le serveur

**Paquet serveur (K-PLT-072).** Le dossier `kilo-server-<version>` est autonome : Node.js 22 ou plus récent suffit,
sans dépôt ni `pnpm`. Extrayez l'archive, puis lancez `./start.sh` (Linux, macOS) ou `start.cmd` (Windows). Le
`README.txt` du dossier résume le démarrage, le jeton de configuration, l'installateur et la sauvegarde. Les commandes
de la suite s'écrivent alors `node dist/backup.js`, `node dist/restore.js`, `node dist/pair.js` et
`node dist/verify-archive.js` au lieu de `pnpm --filter @kilo/server <commande>`. Pour fabriquer ce dossier depuis le
dépôt : `pnpm --filter @kilo/server package` (résultat dans `apps/server/release/`).

Construire depuis le dépôt reste possible (CI : `docs/harness/CI.md`) :

```bash
git clone <adresse du dépôt Kilo> kilo
cd kilo
pnpm install --frozen-lockfile
pnpm --filter @kilo/server build
```

Le dernier produit `apps/server/dist/main.js`. Pour mettre à jour plus tard : récupérer la nouvelle version, relancer
ces trois commandes, redémarrer le serveur. Les migrations de la base s'appliquent seules au démarrage.

## 4. Où sera écrite la configuration

L'installateur écrit un fichier `kilo-server.json` qui contient les mots de passe de la base et le jeton
administrateur. Par défaut ce fichier est créé à côté du paquet serveur (`apps/server/`), donc **dans le dépôt, où
Git ne l'ignore pas**. Pour éviter de le valider par erreur, indiquez un emplacement hors du dépôt avant de lancer
le serveur :

```bash
sudo mkdir -p /etc/kilo        # ou un dossier de votre choix, propriété de l'utilisateur qui lance le serveur
export KILO_CONFIG=/etc/kilo/kilo-server.json
```

Le fichier est créé avec les droits `0600` (lisible par son propriétaire seulement) et n'est pas chiffré.
**Décision provisoire (M5-2).** Ne le copiez pas dans un courriel ni un partage.

## 5. Démarrer le serveur en mode installation

Sans variable `KILO_DATABASE_URL` et sans `kilo-server.json`, le serveur démarre quand même, en mode
installation, avec une mémoire provisoire : tout ce qu'il reçoit est perdu à l'arrêt. Il ne bloque jamais au
démarrage.

```bash
cd kilo
pnpm --filter @kilo/server start
```

(Équivalent direct : `node apps/server/dist/main.js`. Le port se règle avec `PORT`, 3000 par défaut.)

La console affiche l'avertissement de mode installation, puis le bloc d'aide (les adresses réseau dépendent de la
machine ; ici `192.168.1.20` et `10.154.229.27` sont des exemples) :

```text
WARNING: KILO_DATABASE_URL is not set and no kilo-server.json found. Setup mode: ...
Kilo setup mode. Open the Kilo app and choose « Installer le serveur du magasin » on the first screen.
Server address to enter on this computer (ce poste): http://localhost:3000
Addresses on the network, for the other tills:
  http://192.168.1.20:3000
  http://10.154.229.27:3000
On another till, use the address of the store network (usually 192.168.x.x or 10.x.x.x), not a virtual or VPN adapter.
Other addresses of this computer (https required, plain http is refused):
  100.64.0.5 (https requis)
Setup token (one time, keep it private): <le code d'installation>
```

- **Le code d'installation** est la dernière ligne (« Setup token »). Il est tiré au hasard à chaque démarrage en
  mode installation, n'est écrit nulle part ailleurs et n'est valable que pour cette exécution. Si vous
  redémarrez le serveur avant la fin de l'installation, il change : copiez le nouveau.
- Après 5 codes erronés, le serveur refuse les essais suivants pendant quelques minutes.
- **L'adresse** à saisir dans l'application (adresse de base, sans `/setup`) dépend du poste où vous êtes :
  - sur le poste du serveur, la ligne « Server address to enter on this computer (ce poste) », `http://localhost:3000` ;
  - sur les autres caisses, une adresse de la liste « Addresses on the network, for the other tills », par exemple
    `http://192.168.1.20:3000`, prise sur le réseau du magasin (pas une adresse d'un adaptateur virtuel ou VPN).

  `localhost` ne désigne que le poste du serveur lui-même. L'installateur est un écran de l'application Kilo
  (« Installer le serveur du magasin »).

- **Le bloc « Other addresses of this computer (https required, plain http is refused) »** liste les autres
  adresses du poste qui ne sont pas sur le réseau du magasin : Tailscale ou CGNAT (100.64.0.0/10), adresse
  publique. Chaque ligne se termine par `(https requis)`, par exemple `100.64.0.5 (https requis)`. Ces adresses
  ne s'utilisent pas en `http://` : l'application refuse le `http://` vers elles. Ce bloc n'apparaît que si le
  poste a une telle adresse.
- **Sans adresse réseau du magasin**, la console n'affiche que la ligne `localhost` (et, si le poste a une adresse
  VPN ou Tailscale, le bloc « https requis » ci-dessus) : il n'y a ni bloc
  « Addresses on the network, for the other tills » ni ligne `http://<adresse>:3000` pour les autres caisses.
  Cela signifie que ce poste n'est pas sur le réseau du magasin (câble ou Wi-Fi débranché, ou seul un réseau
  virtuel ou VPN). Reconnectez le poste au réseau du magasin, puis redémarrez le serveur pour que la liste
  s'affiche.

Vérification rapide, depuis n'importe quelle machine du réseau :

```bash
curl http://<adresse du serveur>:3000/setup/status
# {"configured":false,"version":"0.0.3","setupTokenRequired":true}
```

**Pare-feu Windows.** Si le serveur tourne sous Windows, le premier démarrage affiche une demande du pare-feu pour
`node.exe`. Cochez **« Réseaux privés »** et autorisez l'accès. Le profil du réseau du poste doit être « Privé ». Si
la demande a été refusée, ou si le profil est « Public », les caisses des autres postes reçoivent « Le serveur ne
répond pas » alors que `localhost` fonctionne. Dans ce cas, autorisez `node.exe` dans le pare-feu Windows, ou passez
le réseau du magasin en « Privé ».

## 6. L'installateur guidé, étape par étape

Ouvrez l'application Kilo sur un poste du magasin (caisse ou ordinateur du gérant). Sur l'écran « Premier
démarrage », touchez **« Installer le serveur du magasin »**. L'écran « Installation du serveur du magasin » montre
sept étapes. Le bouton « Continuer » passe à la suivante, « Étape précédente » revient en arrière, sans rien
perdre.

| # | Étape | Ce qu'il faut faire |
| --- | --- | --- |
| 1 | **Bienvenue** | Saisir l'« Adresse du serveur » (par défaut `http://localhost:3000` ; sur un autre poste que le serveur, mettre l'adresse réseau du serveur) et le « Code d'installation » copié de la console. Le code reste en mémoire de l'écran, il n'est pas enregistré. Si le serveur est déjà installé, l'écran le dit (« Ce serveur est déjà installé ») : il n'y a rien à refaire. |
| 2 | **Base de données** | « Hôte » (`localhost`), « Port » (`5432`), « Compte administrateur » (`postgres`) et son « Mot de passe administrateur ». Ces valeurs sont celles d'une installation habituelle. Le mot de passe sert une fois et n'est jamais enregistré. |
| 3 | **Vérifications** | Chaque contrôle s'affiche avec son explication : connexion, version de PostgreSQL (14 minimum), droit de créer des comptes et une base, base et comptes déjà existants, port libre. Un échec bloque et indique comment le corriger (« Relancer les vérifications » après correction). Un avertissement (par exemple un compte `kilo_app` déjà présent, dont le mot de passe sera remplacé) demande de cocher « Je comprends les avertissements et je veux continuer ». |
| 4 | **Comptes** | Choisir « Recommandé » (voir le paragraphe 7) ou « Personnalisé » (paragraphe 8). Une notice « Décision provisoire » rappelle que le code d'installation s'affiche dans la console, que les secrets ne sont montrés qu'une fois et que le fichier de configuration n'est pas chiffré. |
| 5 | **Récapitulatif** | Relire le serveur, le type d'installation, le magasin, le port, la base et les comptes. « Rien n'est supprimé. » Lancer avec « Lancer l'installation ». |
| 6 | **Installation** | Progression en direct : création du compte propriétaire, du compte de l'application, de la base, droits, création des tables, contrôle du journal en ajout seul, écriture du fichier de configuration, premier code d'association, bascule du serveur sur PostgreSQL. Ne fermez pas la fenêtre. En cas d'échec, la ligne en échec est indiquée et « Réessayer » reprend : les étapes déjà faites sont marquées « Déjà fait ». |
| 7 | **Terminé** | « Le serveur est installé ». Affiche, **une seule fois**, le « Jeton administrateur » et le « Premier code d'association », plus le chemin du « Fichier de configuration ». « Notez-les maintenant : ils ne seront plus affichés. » Voir le paragraphe 9. |

Si le serveur affiche « Redémarrez le serveur pour qu'il utilise PostgreSQL », c'est que la mémoire provisoire
contenait déjà des données (par exemple une caisse associée avant la fin) : arrêtez le serveur (Ctrl+C) et relancez-le
avec la même commande. Il lira `kilo-server.json` et se connectera à PostgreSQL.

### Réinstaller : « Repartir de zéro »

Si l'étape « Vérifications » trouve déjà une base ou des comptes Kilo, l'installateur les réutilise par défaut. Le bouton « Repartir de zéro » les **supprime définitivement** : la base de données Kilo, les deux comptes Kilo (propriétaire et application) et le fichier de configuration du serveur. Une fenêtre de confirmation liste ces éléments et le bouton « Supprimer définitivement » ne s'active qu'après avoir tapé `SUPPRIMER`. Les tickets, le stock et l'archive fiscale de cette base sont **perdus définitivement et ne peuvent pas être récupérés** : exportez les archives fiscales (et faites une sauvegarde) avant. Décision provisoire : la durée légale de conservation reste à confirmer. Une installation neuve est ensuite créée. Cette suppression n'existe que dans l'installateur, en mode installation.

## 7. Pourquoi deux comptes (installation recommandée)

| Compte | Rôle | Droits |
| --- | --- | --- |
| `kilo_owner` | Crée les tables et applique les mises à jour de Kilo. Utilisé à l'installation et aux mises à jour (au démarrage du serveur, pour les migrations). | Propriétaire de la base `kilo` |
| `kilo_app` | Sert au serveur au quotidien. | Lire et ajouter dans le journal des ventes (`events`), jamais modifier ni supprimer. Un déclencheur de la base refuse aussi `UPDATE`, `DELETE` et `TRUNCATE` sur ce journal. |

C'est la protection de l'invariant « le journal ne se modifie pas » : même si le serveur ou son mot de passe était
détourné, le compte qu'il utilise ne peut pas réécrire l'histoire des ventes. Les mots de passe sont générés par
l'installateur, copiés dans le fichier de configuration et n'ont pas à être retenus. À l'étape 6, l'installateur
vérifie que `kilo_app` ne peut pas modifier `events` (étape « Contrôle du journal en ajout seul »).

## 8. Installation personnalisée

Choisir « Personnalisé » à l'étape 4 pour utiliser une base ou des comptes existants (par exemple une base gérée
par un prestataire). Deux champs :

- « Adresse de connexion du serveur (compte de l'application) » : `postgres://compte:motdepasse@hôte:5432/base`.
- « Adresse de connexion du propriétaire (facultatif) » : même format, utilisée seulement pour les mises à jour de
  la base. Laissée vide, un seul compte fait tout : l'écran avertit « Un seul compte : protection réduite », car ce
  compte pourrait alors modifier la structure du journal. Préférez deux comptes.

Contrainte importante : les migrations accordent leurs droits au rôle nommé **`kilo_app`** s'il existe dans le
cluster PostgreSQL. Avec un autre nom de compte applicatif, ces droits ne sont pas accordés
automatiquement (voir `apps/server/README.md`) : utilisez plutôt `kilo_app`.

## 9. Noter les secrets, puis associer la première caisse

À l'étape « Terminé » :

1. Noter le **jeton administrateur** dans le gestionnaire de mots de passe du gérant. Il sert à émettre des codes
   d'association, révoquer une caisse et lancer un audit. Il est aussi écrit dans `kilo-server.json`.
   S'il est défini dans l'environnement du serveur (`KILO_ADMIN_TOKEN`), l'écran l'indique et ne crée pas de jeton.
2. Noter le **premier code d'association** (8 caractères, usage unique, valable environ 15 minutes ; la date
   d'expiration est affichée).
3. Toucher **« Associer cette caisse maintenant »**. En cas d'échec (« L'association a échoué »), vérifier que le
   serveur est joignable ; si le code a expiré, en émettre un autre (paragraphe 12).

Le message « Mettez en place les sauvegardes du serveur » renvoie à [runbook.md](runbook.md), section Sauvegarde.
**Décision provisoire (M5-3)** : les sauvegardes ne sont pas chiffrées par Kilo et restent à la charge de l'exploitant.

## 10. Variables d'environnement et `kilo-server.json`

Le serveur lit d'abord l'environnement, puis `kilo-server.json`. **L'environnement l'emporte.**

| Réglage | Variable | Clé dans `kilo-server.json` | Défaut |
| --- | --- | --- | --- |
| Base de l'application | `KILO_DATABASE_URL` | `databaseUrl` | aucune : mode installation |
| Base pour les migrations | `KILO_MIGRATION_DATABASE_URL` | `migrationDatabaseUrl` | la même que celle de l'application |
| Jeton administrateur | `KILO_ADMIN_TOKEN` | `adminToken` | aucun : routes `/admin/*` fermées |
| Port | `PORT` | `port` | 3000 |
| Emplacement du fichier | `KILO_CONFIG` | | `apps/server/kilo-server.json` |
| Derrière un reverse proxy | `KILO_TRUST_PROXY` | | désactivé |
| Origines web autorisées en plus | `KILO_ALLOWED_ORIGINS` (séparées par des virgules) | `allowedOrigins` (liste) | aucune en plus |

Les applications des caisses (Tauri, Capacitor, web servi en local) sont toujours autorisées à appeler le serveur (CORS). Si la
caisse web est servie depuis une autre adresse, ajoutez son origine (par exemple `https://caisse.exemple.fr`) dans
`KILO_ALLOWED_ORIGINS`. L'accès reste protégé par les jetons, pas par les cookies.

Quand `KILO_DATABASE_URL` est défini dans l'environnement, `migrationDatabaseUrl` du fichier est ignoré (seule
`KILO_MIGRATION_DATABASE_URL` compte). Le fichier ne contient jamais le mot de passe administrateur de PostgreSQL.

Exemple de démarrage sans fichier (tout par l'environnement) :

```bash
KILO_DATABASE_URL='postgres://kilo_app:<mot de passe app>@localhost:5432/kilo' \
KILO_MIGRATION_DATABASE_URL='postgres://kilo_owner:<mot de passe owner>@localhost:5432/kilo' \
KILO_ADMIN_TOKEN='<jeton long et aléatoire>' \
pnpm --filter @kilo/server start
```

Au démarrage normal, la console affiche `PostgreSQL ready, migrations applied: N` (N vaut 0 quand tout est déjà à
jour). Si PostgreSQL est arrêté ou si un mot de passe est faux, le serveur s'arrête avec l'erreur de connexion :
corrigez, puis relancez.

## 11. Reverse proxy et `KILO_TRUST_PROXY`

Les caisses acceptent `http://` seulement vers ces hôtes du réseau local :

- adresse privée : `10.x.x.x`, `172.16.x.x` à `172.31.x.x`, `192.168.x.x` ;
- lien local : `169.254.x.x` ;
- IPv6 locale : `fc00::/7` (ULA) et `fe80::/10` (lien local) ;
- nom en `.local` (par exemple `kilo-server.local`) ;
- nom court sans point (par exemple `kilo-server`) : il est résolu avec le suffixe de recherche DNS du poste (ou
  LLMNR et NetBIOS sous Windows), donc il peut désigner une autre machine que le serveur. Préférez l'adresse IP ;
- `localhost`, `127.x.x.x` et `::1` (ce poste).

Les caisses refusent `http://` vers toute autre adresse, en particulier une adresse publique et `100.64.x.x`
(Tailscale, CGNAT) : message « Adresse non sécurisée : utilisez https ». Ce refus vaut aussi dans l'installateur.

**Décision provisoire (M6-6), réseau de confiance uniquement.** Entre les caisses et le serveur, le trafic en HTTP
n'est pas chiffré : les jetons et les données circulent en clair sur le réseau. Cela n'est acceptable que sur un
réseau local maîtrisé, sans Wi-Fi ouvert ni appareil inconnu. Pour chiffrer ce trafic, placez devant le port 3000 un
reverse proxy qui fournit le HTTPS (nginx, Caddy, Traefik...). C'est recommandé : les caisses saisissent alors
l'adresse `https://` du proxy. La configuration du proxy dépend du produit choisi et n'est pas couverte ici ; elle
doit transmettre l'en-tête `X-Forwarded-For`.

Dans ce cas, démarrez le serveur avec `KILO_TRUST_PROXY` :

| Valeur | Sens |
| --- | --- |
| `true` | faire confiance au proxy |
| un nombre (`1`) | nombre de proxys devant le serveur |
| une liste d'adresses ou de CIDR séparés par des virgules | proxys connus |

Pourquoi : sans cette variable, le serveur voit toutes les requêtes venir de l'adresse du proxy, et le verrouillage
des codes d'association (5 erreurs puis blocage) s'applique alors à tout le magasin d'un coup. À l'inverse, **ne
l'activez pas** quand le serveur est joignable directement : un client pourrait falsifier `X-Forwarded-For`.

```bash
KILO_TRUST_PROXY=1 pnpm --filter @kilo/server start
```

## 12. Installation manuelle (secours)

À utiliser si l'installateur ne peut pas être utilisé (écran indisponible, base gérée à la main). Vérifié sur
PostgreSQL 16. Remplacez les mots de passe (longs, aléatoires, différents).

Écrire ce fichier SQL (par exemple `/tmp/kilo-roles.sql`) :

```sql
CREATE ROLE kilo_owner LOGIN PASSWORD 'MOT-DE-PASSE-OWNER';
CREATE ROLE kilo_app LOGIN PASSWORD 'MOT-DE-PASSE-APP';
CREATE DATABASE kilo OWNER kilo_owner;
GRANT CONNECT ON DATABASE kilo TO kilo_app;
\c kilo
GRANT USAGE ON SCHEMA public TO kilo_app;
```

Puis l'exécuter avec le compte système `postgres` (en le passant sur l'entrée standard, le compte `postgres` n'a
pas forcément accès à vos dossiers) :

```bash
sudo -u postgres psql -v ON_ERROR_STOP=1 < /tmp/kilo-roles.sql
```

Garder `log_statement` à `none` ou `mod` pendant cette opération : avec `ddl`, PostgreSQL écrit les mots de passe de
`CREATE ROLE` dans son journal. Supprimez ensuite `/tmp/kilo-roles.sql`.

Démarrer le serveur avec les variables du paragraphe 10. Les migrations (5 à ce jour) créent les tables et
accordent à `kilo_app` uniquement `SELECT` et `INSERT` sur `events` (plus les droits des tables d'appareils et
d'archives). **Les rôles doivent exister avant le premier démarrage** : sinon les droits ne sont pas accordés.

## 13. Vérifications après l'installation

```bash
# 1. Le serveur répond
curl http://<serveur>:3000/health
# {"status":"ok"}

# 2. Il est installé
curl http://<serveur>:3000/setup/status
# {"configured":true,"version":"0.0.3","setupTokenRequired":false}

# 3. La clé du serveur (signature des archives) est publiée
curl http://<serveur>:3000/v1/server-key

# 4. L'audit de la chaîne du magasin répond (0 événement avant la première vente)
curl -H "Authorization: Bearer <jeton administrateur>" http://<serveur>:3000/admin/stores/<magasin>/audit
# {"storeId":"store-1","eventCount":0,"ok":true,"items":[]}
```

Le « magasin » est l'identifiant affiché à l'étape Récapitulatif (`store-1` par défaut).

Contrôle de l'ajout seul (facultatif, pour un technicien) : avec le compte `kilo_app`, la commande
`UPDATE events SET store_id = store_id` doit répondre `permission denied for table events`.

Le fichier de configuration doit être lisible par son propriétaire seulement : `ls -l /etc/kilo/kilo-server.json`
affiche `-rw-------`.

## 14. Associer les autres caisses

Chaque caisse a besoin d'un code d'association, à usage unique, valable environ 15 minutes, émis avec le jeton
administrateur :

```bash
KILO_ADMIN_TOKEN='<jeton administrateur>' KILO_SERVER_URL='http://<serveur>:3000' \
  pnpm --filter @kilo/server pair -- --store store-1 --device caisse-2 --label "Caisse 2"
# Pairing code: XXXX-XXXX
# Expires: <date> (single use)
```

`--device` (identifiant de la caisse) et `--label` sont facultatifs. Sur la caisse, dans **Réglages**, rubrique
**Synchronisation** : saisir l'adresse du serveur et le « Code d'association » (8 caractères, espaces et tirets
acceptés), puis **« Associer cet appareil »**. Le message « Cet appareil est associé au serveur » confirme. Sur un
poste neuf (premier démarrage), la même saisie se fait sur l'écran « Premier démarrage ».

Après 5 codes faux, l'association est bloquée quelques minutes (« Trop de tentatives »).

## Application mobile

L'application mobile Kilo (Android, iOS) se configure depuis une caisse ou le poste du gérant, sans saisir l'adresse du
serveur à la main :

1. Sur la caisse ou le poste du gérant, ouvrir **Réglages**, section **Application mobile**, puis toucher
   **« Afficher le QR »**. L'écran montre le QR, l'« Adresse du serveur », le « Code à usage unique » et le « Texte de
   configuration » avec le bouton **« Copier le texte »**.
2. **Avec la caméra (Android)** : dans l'application mobile, toucher « Scanner le QR de configuration » et viser le QR.
   L'appareil se configure, puis reste connecté jusqu'à la déconnexion.
3. **Sans caméra (iOS, ou si le scan échoue)** : toucher « Copier le texte » sur la caisse, envoyer ce texte au téléphone
   (message, courriel ou presse-papiers partagé), le coller dans le champ « Texte de configuration » de l'application
   mobile, puis toucher « Configurer cet appareil ».

Le QR contient l'adresse du serveur et un code d'appairage à usage unique, jamais un jeton permanent. Le code expire
après quelques minutes : si le message « Ce code a expiré » apparaît, toucher « Nouveau code » dans Réglages. Un QR émis
par un autre magasin est refusé.

**Décision provisoire (M7-1).** Le QR de configuration n'a pas encore fait l'objet d'une revue de sécurité : la durée
de validité du code et la portée de la session mobile sont provisoires (`docs/plans/post-mvp-checklist.md`).

## Boutique en ligne

La boutique en ligne montre aux clients les produits publiés par le magasin : prix, promotions, niveau de stock et
photos. Elle se trouve sur le serveur du magasin, à l'adresse suivante.

**Ouvrir la boutique depuis un autre appareil du magasin (Wi-Fi du magasin).** Sur un téléphone ou un ordinateur
connecté au même Wi-Fi que le serveur, ouvrir le navigateur et saisir l'adresse indiquée dans « Réglages », avec
`/boutique/` ajouté à la fin :

```text
http://<adresse du serveur>:<port>/boutique/
```

Par exemple `http://192.168.1.20:3000/boutique/`. L'adresse du serveur et le port sont les mêmes que dans Réglages.

**Publier les produits.** Sur la caisse, ouvrir Gestion › « Boutique en ligne ». Choisir les produits à publier, puis
compléter leur description et leur photo, si besoin. Ajouter aussi les bandeaux promotionnels, les paniers et les
offres en pourcentage, et les informations de retrait. Les produits non publiés n'apparaissent pas dans la boutique.
Les offres en pourcentage ne s'affichent que dans la boutique : elles ne sont pas appliquées à la caisse
(**Décision provisoire**).

**Photos.** Seuls les postes manager peuvent envoyer des photos. Les photos sont redimensionnées automatiquement lors
de l'envoi ; il n'est pas nécessaire de les retoucher.

**Réseau du magasin uniquement, pour l'instant.** La boutique n'est accessible que depuis le réseau du magasin. La
publication sur Internet viendra dans une prochaine version.

**Héberger le site ailleurs (facultatif).** Le paquet `kilo-0.0.3-web.zip` peut aussi être mis en ligne sur un autre
site que le serveur du magasin. Dans ce cas :

1. Dans le dossier du site, ouvrir le fichier `config.json` et régler `apiBaseUrl` sur l'adresse du serveur du magasin
   (par exemple `https://serveur.exemple.fr`).
2. Sur le serveur, ajouter l'adresse du site (son origine, par exemple `https://boutique.exemple.fr`) à la variable
   `KILO_STOREFRONT_ORIGINS`, puis redémarrer le serveur. Voir le paragraphe 10 pour la façon de régler les variables.

## 15. Problèmes courants à l'installation

| Symptôme | Cause probable | Action |
| --- | --- | --- |
| « Le serveur ne répond pas » à l'étape 1 | Serveur arrêté, mauvaise adresse, pare-feu | Vérifier `curl .../health`, l'adresse et le port |
| « Code d'installation incorrect » ou blocage | Mauvais code, ou serveur redémarré depuis | Copier la dernière ligne « Setup token » de la console actuelle ; attendre si bloqué |
| « Ce serveur est déjà installé » | Installation déjà faite | Associer la caisse avec un code (paragraphe 14) |
| Échec de la vérification de la connexion | PostgreSQL arrêté, mot de passe ou compte faux | Contrôler hôte, port, compte, mot de passe |
| Échec « ne peut pas créer de comptes » | Compte administrateur non superutilisateur | Utiliser `postgres` |
| Échec « port déjà utilisé » | Autre programme sur le port | Arrêter ce programme ou changer `PORT` |
| Installation arrêtée sur une étape | Voir la ligne en échec | « Réessayer » : les étapes faites ne sont pas refaites, rien n'est supprimé |
| Kilo Serveur affiche « PostgreSQL est introuvable » | PostgreSQL est arrêté ou pas installé | Démarrer le service PostgreSQL (ou l'installer), puis redémarrer le serveur |
| Kilo Serveur affiche « La base de données Kilo est introuvable » | PostgreSQL fonctionne, mais la base Kilo a été supprimée | Cliquer sur « Réinstaller » puis confirmer : vos réglages actuels sont archivés (fichier `kilo-server.json.archive-AAAAMMJJ_HHMM`, rien n'est supprimé), le serveur redémarre en mode installation. Relancer ensuite « Installer le serveur » depuis l'app Kilo. Pour repartir de zéro et supprimer la base et les comptes existants : « Repartir de zéro » à l'étape « Vérifications » (taper `SUPPRIMER`; tickets, stock et archive fiscale perdus définitivement) |
| Kilo Serveur affiche « PostgreSQL refuse le compte Kilo » | Le compte Kilo a été supprimé dans PostgreSQL ou son mot de passe a changé | Même action : « Réinstaller », puis refaire l'installation guidée (elle recrée les comptes) |
