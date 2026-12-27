# Héberger Kilo chez Hostinger, avec la base chez Neon

**Décision provisoire.** Ce chemin n'a pas été essayé de bout en bout chez Hostinger ni chez Neon. Le paquet du serveur
et les commandes SQL ont été essayés sur un ordinateur de développement ; les noms des menus et les chiffres des offres
peuvent avoir changé. Lisez le paragraphe 9 avant de commencer.

Ce qu'il vous faut :

- une offre Hostinger avec « Node.js web app » (Business ou Cloud) et votre nom de domaine ;
- un compte Neon (la base de données PostgreSQL, que Hostinger ne fournit pas) ;
- sur l'ordinateur du magasin, [Node.js 22](https://nodejs.org) pour créer les mots de passe et faire les sauvegardes.

Comptez une à deux heures. Gardez au fur et à mesure les mots de passe et les adresses dans un gestionnaire de mots de
passe, jamais dans un courriel.

Les ventes en caisse ne dépendent pas de ce serveur : sans lui, la caisse continue à vendre et synchronise plus tard.

## 0. Créer les mots de passe

Ouvrez un terminal (Windows : « PowerShell » ; Mac : « Terminal ») et lancez cette commande **quatre fois** :

```bash
node -e "console.log('Kl-' + require('crypto').randomBytes(24).toString('hex'))"
```

Notez les quatre résultats : mot de passe propriétaire, mot de passe application, jeton administrateur, secret des liens
de commande. Ils doivent être différents. Ils ne contiennent aucun caractère à transformer dans une adresse.

## 1. Neon (la base de données)

1. Créez un compte sur neon.com, puis un projet. Région : **Europe (Frankfurt)**. Version de PostgreSQL : **17** ou 16.
2. Ouvrez **SQL Editor**. Exécutez les commandes suivantes **une par une**, en remplaçant les deux textes en majuscules
   par vos mots de passe (gardez les apostrophes) :

```sql
CREATE ROLE kilo_owner LOGIN PASSWORD 'MOT_DE_PASSE_PROPRIETAIRE';
```

```sql
CREATE ROLE kilo_app LOGIN PASSWORD 'MOT_DE_PASSE_APPLICATION';
```

```sql
GRANT kilo_owner TO CURRENT_USER;
```

```sql
CREATE DATABASE kilo OWNER kilo_owner;
```

```sql
GRANT CONNECT ON DATABASE kilo TO kilo_app;
```

3. En haut de l'éditeur, **changez de base de données** : choisissez `kilo` (rechargez la page si elle n'apparaît pas).
   Puis exécutez :

```sql
GRANT USAGE, CREATE ON SCHEMA public TO kilo_owner;
```

```sql
GRANT USAGE ON SCHEMA public TO kilo_app;
```

Créez ces deux comptes avec ces commandes, pas avec le bouton « New role » de Neon : ce bouton donne des droits
étendus, et le compte de l'application ne doit pouvoir qu'ajouter et lire. Faites-le **avant** le premier démarrage du
serveur.

4. Trouvez l'adresse du serveur de base : bouton **Connect**, puis **désactivez « Connection pooling »**. L'adresse
   affichée contient `@ep-quelque-chose.eu-central-1.aws.neon.tech`. Il faut l'adresse **directe** : si le nom contient
   `-pooler`, le serveur Kilo ne démarrera pas correctement.
5. Composez vos deux adresses de connexion (remplacez le mot de passe et `HOTE` par le nom direct ci-dessus) :

```
postgresql://kilo_app:MOT_DE_PASSE_APPLICATION@HOTE/kilo?sslmode=require
postgresql://kilo_owner:MOT_DE_PASSE_PROPRIETAIRE@HOTE/kilo?sslmode=require
```

L'offre gratuite met la base en veille après quelques minutes sans activité : la première demande suivante prend un
moment de plus. La caisse n'attend jamais le serveur pour vendre.

**Vous avez déjà un serveur Kilo dans le magasin avec des ventes ?** Ne partez pas d'une base vide : voyez la
restauration au paragraphe 7, à faire **avant** le paragraphe 3.

## 2. Télécharger le serveur

Sur la page des versions du projet (GitHub, « Releases »), téléchargez `kilo-server-<version>.zip`.

L'archive contient un dossier `kilo-server-<version>`. Hostinger attend les fichiers **à la racine** de l'archive :

1. Décompressez l'archive.
2. Ouvrez le dossier `kilo-server-<version>`. Il doit contenir `package.json`, `package-lock.json` et les dossiers
   `dist`, `migrations`, `vendor`. S'il n'y a ni `vendor` ni `package-lock.json`, la version est trop ancienne pour ce
   guide : prenez une version plus récente.
3. Sélectionnez **tout son contenu sauf `node_modules`** (Hostinger le réinstalle), puis clic droit, « Compresser dans
   un fichier ZIP » (Windows) ou « Compresser » (Mac).

En ligne de commande (Mac, Linux), depuis le dossier décompressé :
`cd kilo-server-<version> && zip -r ../kilo-hostinger.zip . -x "node_modules/*"`

## 3. Hostinger : déposer l'application

Dans hPanel : **Websites → Add Website → Node.js app**, puis l'envoi d'une archive (« Upload »).

| Réglage | Valeur |
| --- | --- |
| Framework | Other (ou Fastify) |
| Version de Node.js | 22 |
| Gestionnaire de paquets | npm |
| Commande de build | laisser vide |
| Fichier d'entrée (entry file) | `dist/main.js` |

Si l'application ne démarre pas et que le journal contient `ERR_REQUIRE_ASYNC_MODULE` ou `ERR_REQUIRE_ESM`, mettez
`app.cjs` comme fichier d'entrée.

## 4. Variables d'environnement

Ajoutez-les dans les réglages de l'application (une ligne `NOM=valeur` chacune, sans guillemets), puis
**redéployez**. Toute modification d'une variable demande un redéploiement.

| Variable | Valeur | À quoi elle sert |
| --- | --- | --- |
| `KILO_DATABASE_URL` | l'adresse `kilo_app` | Connexion de tous les jours (ajout et lecture) |
| `KILO_MIGRATION_DATABASE_URL` | l'adresse `kilo_owner` | Mises à jour de la base au démarrage, sauvegardes |
| `KILO_ADMIN_TOKEN` | le jeton administrateur | Protège les commandes d'administration (`/admin/...`) |
| `KILO_ORDER_TOKEN_SECRET` | le secret des liens (32 caractères au moins) | Signe les liens de suivi de commande des clients |
| `KILO_TRUST_PROXY` | `1` | Le serveur voit la vraie adresse des visiteurs derrière Hostinger |
| `KILO_STOREFRONT_STORE_ID` | `store-1` (votre identifiant de magasin) | Magasin affiché dans la boutique |
| `KILO_PII_RETENTION_MONTHS` | `24` | Durée de conservation des coordonnées des clients |

Facultatives, seulement si le cas se présente :

- `KILO_STOREFRONT_ORIGINS=https://www.exemple.fr` : uniquement si la boutique est affichée sur un **autre** domaine que
  le serveur (plusieurs adresses séparées par des virgules, jamais `*`).
- `KILO_ALLOWED_ORIGINS` : uniquement si une version web de la caisse, hébergée ailleurs, doit appeler ce serveur.
  L'application installée et l'application mobile n'en ont pas besoin.

Ne définissez **pas** `PORT` (Hostinger le fournit), ni `KILO_SOFTWARE_VERSION` (lue dans le paquet), ni `KILO_CONFIG`.
N'utilisez pas l'installateur guidé de l'application : ici tout passe par ces variables.

Changer `KILO_ORDER_TOKEN_SECRET` plus tard coupe tous les liens de suivi déjà envoyés.

## 5. Domaine et https

Dans Hostinger, reliez votre domaine (ou un sous-domaine, par exemple `boutique.exemple.fr`) à l'application et activez
le certificat SSL. Puis, dans un navigateur :

1. `https://<domaine>/health` doit afficher `{"status":"ok"}`.
2. Le journal de l'application doit contenir `PostgreSQL ready, migrations applied`.
3. `https://<domaine>/boutique/` affiche la boutique. Elle reste vide ou indique un magasin introuvable tant qu'aucune
   caisse n'a synchronisé.

`/health` répond aussi quand les variables de la base manquent : c'est la ligne du journal qui prouve que la base est
utilisée.

## 6. Associer une caisse

Depuis l'ordinateur du magasin (ce n'est pas sur Hostinger), demandez un code à usage unique.

Windows (PowerShell) :

```powershell
$jeton = 'JETON_ADMINISTRATEUR'
Invoke-RestMethod -Method Post -Uri 'https://DOMAINE/admin/pairing-codes' `
  -Headers @{ Authorization = "Bearer $jeton" } -ContentType 'application/json' `
  -Body '{"storeId":"store-1","label":"Caisse 1"}'
```

Mac, Linux :

```bash
curl -X POST https://DOMAINE/admin/pairing-codes \
  -H 'Authorization: Bearer JETON_ADMINISTRATEUR' \
  -H 'Content-Type: application/json' \
  -d '{"storeId":"store-1","label":"Caisse 1"}'
```

La réponse contient `code` et `expiresAt` (15 minutes). Sur la caisse : **Réglages → Synchronisation**, saisissez
`https://DOMAINE` et le code, puis **« Associer cet appareil »**.

Variante par SSH (si votre offre le permet) : allez dans le dossier de l'application et lancez
`KILO_ADMIN_TOKEN=JETON_ADMINISTRATEUR node dist/pair.js --store store-1 --url https://DOMAINE`.

## 7. Sauvegardes

La possibilité de revenir en arrière dans l'offre gratuite de Neon est **courte** : elle ne remplace pas une sauvegarde.
Depuis l'ordinateur du magasin, décompressez l'archive du serveur (paragraphe 2, **avec** `node_modules`) et, dans le
dossier `kilo-server-<version>` :

Windows (PowerShell) :

```powershell
$env:KILO_MIGRATION_DATABASE_URL = 'ADRESSE_KILO_OWNER'
node dist/backup.js "$HOME\Documents\kilo-$(Get-Date -Format yyyy-MM-dd).jsonl"
```

Mac, Linux :

```bash
KILO_MIGRATION_DATABASE_URL='ADRESSE_KILO_OWNER' node dist/backup.js ~/kilo-$(date +%F).jsonl
```

La commande affiche `backup written` puis le nombre de lignes de chaque table. Un fichier existant n'est jamais écrasé.

- Une sauvegarde par jour, et toujours avant une mise à jour.
- Le fichier est **en clair** (coordonnées des clients, clé de signature des archives) : chiffrez-le et gardez une copie
  **hors du magasin** (disque externe emporté, espace chiffré).

**Restaurer** (base vide uniquement, donc avant le premier démarrage du serveur sur cette base) : même variable, puis
`node dist/restore.js chemin/vers/la-sauvegarde.jsonl`. Les étapes SQL du paragraphe 1 doivent être faites avant.

## 8. Mettre à jour

1. Faites une sauvegarde (paragraphe 7).
2. Préparez l'archive de la nouvelle version (paragraphe 2).
3. Dans hPanel, envoyez-la sur la même application et redéployez. Les variables sont conservées : vérifiez-le.
4. Contrôlez `/health` et le journal. Les mises à jour de la base s'appliquent seules au démarrage ; revenir à une
   version antérieure n'est pas prévu.

## 9. Limites et précautions

| Limite | Statut |
| --- | --- |
| Ce chemin n'est pas essayé de bout en bout chez Hostinger et Neon. Faites un essai avec de fausses données avant d'ouvrir la boutique aux clients. | **Décision provisoire** (post-MVP) |
| Neon gratuit : 1 Go de stockage et 100 « CU-heures » de calcul par mois (chiffres à vérifier sur leur site). Une caisse allumée synchronise toutes les 15 secondes et empêche la mise en veille : éteignez les caisses hors ouverture et surveillez la consommation dans Neon. Quota épuisé ou stockage plein : la synchronisation et les commandes en ligne s'arrêtent (la caisse continue à vendre). | **Décision provisoire** (post-MVP) |
| RGPD : les données des clients (nom, téléphone, e-mail) sont stockées chez Neon (région européenne) et passent par Hostinger. Ce sont des sous-traitants à déclarer (registre des traitements, contrat de sous-traitance, information des clients). | **Décision provisoire** (post-MVP) |
| L'effacement automatique des anciennes coordonnées se fait au démarrage puis chaque jour, **seulement pendant que l'application tourne**. | **Décision provisoire** (post-MVP) |
| Les adresses `/admin/...` sont accessibles depuis internet, protégées par le seul jeton administrateur (le kit VPS de `hosting.md` les bloque). Jeton long, jamais partagé ; en cas de doute, changez-le et redéployez. | **Décision provisoire** (post-MVP) |
| Les compteurs contre les essais répétés (connexions, commandes) sont en mémoire : un redémarrage les remet à zéro. | **Décision provisoire** (post-MVP) |

## 10. En cas de problème

Les journaux de l'application sont dans hPanel, sur la page de l'application Node.js (journaux d'exécution et de
déploiement).

| Ce que vous voyez | Cause probable et solution |
| --- | --- |
| `PostgreSQL ready, migrations applied: N` | Tout va bien. `N` vaut 0 après le premier démarrage. |
| `WARNING: KILO_DATABASE_URL is not set ... Setup mode` | Les variables manquent ou le redéploiement n'a pas été fait. **Corrigez tout de suite** : dans ce mode rien n'est conservé et l'installation du serveur est ouverte à qui lit le journal. |
| `password authentication failed` | Mauvais mot de passe ou mauvais compte dans l'adresse. |
| `permission denied for ...` | Une commande du paragraphe 1 manque, ou les deux adresses sont inversées. |
| Erreur `SSL` ou `connection is insecure` | L'adresse doit se terminer par `?sslmode=require`. |
| `SECURITY WARNING: The SSL modes 'prefer', 'require'...` | Simple avertissement : la connexion est chiffrée et le certificat vérifié. |
| Démarrage bloqué ou erreur de verrou, hôte contenant `-pooler` | Utilisez l'adresse directe (paragraphe 1, point 4). |
| `ENOTFOUND` | Nom d'hôte mal recopié. |
| `Cannot find package '@kilo/core'` | L'archive a perdu le dossier `vendor` ou est trop ancienne : refaites le paragraphe 2. |
| `ERR_REQUIRE_ASYNC_MODULE` ou `ERR_REQUIRE_ESM` | Fichier d'entrée `app.cjs` (paragraphe 3). |
| Première page lente après une pause | La base Neon sort de veille : normal. |
