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

**Caractères spéciaux dans un mot de passe.** Dans ces adresses (`KILO_DATABASE_URL` et `KILO_MIGRATION_DATABASE_URL`),
les caractères `@ : / ? # % &` et les espaces doivent être encodés en pourcentage (`@` devient `%40`), sinon ils sont
mal lus ou réencodés sans avertissement. Le plus simple est un mot de passe sans ces caractères : ceux du paragraphe 0
n'en contiennent pas, et les mots de passe générés par Neon ne contiennent que des lettres et des chiffres. La commande
`CREATE ROLE` ci-dessus reçoit toujours le mot de passe tel quel, sans encodage.

L'offre gratuite met la base en veille après quelques minutes sans activité : la première demande suivante prend un
moment de plus. La caisse n'attend jamais le serveur pour vendre.

**Vous avez déjà un serveur Kilo dans le magasin avec des ventes ?** Ne partez pas d'une base vide : voyez la
restauration au paragraphe 7, à faire **avant** le paragraphe 3.

## 2. Télécharger le serveur

Sur la page des versions du projet (GitHub, « Releases »), téléchargez **`kilo-server-<version>-hostinger.zip`**
(version 0.1.1 ou plus récente).

C'est cette archive que vous enverrez à Hostinger, **telle quelle** : ne la décompressez pas et ne la recompressez pas.
Les fichiers (`package.json`, `package-lock.json`, `dist`, `migrations`, `vendor`) sont déjà à la racine, et Hostinger
installe lui-même `node_modules`.

L'autre archive, `kilo-server-<version>.zip`, contient un dossier complet avec `node_modules` : elle sert sur
l'ordinateur du magasin, pour les sauvegardes (paragraphe 7).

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
| `KILO_HOSTED` | `1` | Serveur sur internet : jamais d'installation guidée, arrêt avec une erreur si la base manque ; les adresses `/setup/...` répondent « 404 » |
| `KILO_DATABASE_URL` | l'adresse `kilo_app` | Connexion de tous les jours (ajout et lecture) |
| `KILO_MIGRATION_DATABASE_URL` | l'adresse `kilo_owner` | Mises à jour de la base au démarrage, sauvegardes |
| `KILO_ADMIN_TOKEN` | le jeton administrateur | Protège les commandes d'administration (`/admin/...`) |
| `KILO_ORDER_TOKEN_SECRET` | le secret des liens (32 caractères au moins) | Signe les liens de suivi de commande des clients |
| `KILO_TRUST_PROXY` | `1` (**obligatoire** chez Hostinger ; à vérifier, paragraphe 6) | Le serveur voit la vraie adresse des visiteurs derrière Hostinger |
| `KILO_STOREFRONT_STORE_ID` | votre identifiant de magasin (voir ci-dessous) | Magasin affiché dans la boutique |
| `KILO_PII_RETENTION_MONTHS` | `24` | Durée de conservation des coordonnées des clients |

**Quel identifiant de magasin ?**

- Une caisse est **déjà associée** à un serveur (le vôtre, dans le magasin, par exemple) : ouvrez **Réglages →
  Synchronisation** sur la caisse et recopiez la valeur du champ **« Identifiant du magasin »**, à l'identique. Utilisez
  cette valeur ici **et** dans les commandes du paragraphe 6, à la place de `store-1`.
- **Première installation**, aucune caisse associée : `store-1` convient.

Avec un autre identifiant, la boutique affiche le mauvais magasin (ou un magasin vide), et une caisse serait associée à
un second magasin.

Facultatives, seulement si le cas se présente :

- `KILO_STOREFRONT_ORIGINS=https://www.exemple.fr` : uniquement si la boutique est affichée sur un **autre** domaine que
  le serveur (plusieurs adresses séparées par des virgules, jamais `*`).
- `KILO_ALLOWED_ORIGINS` : uniquement si une version web de la caisse, hébergée ailleurs, doit appeler ce serveur.
  L'application installée et l'application mobile n'en ont pas besoin.

Ne définissez **pas** `PORT` (Hostinger le fournit), ni `KILO_SOFTWARE_VERSION` (lue dans le paquet), ni `KILO_CONFIG`.
N'utilisez pas l'installateur guidé de l'application : ici tout passe par ces variables, et `KILO_HOSTED=1` le
désactive sur le serveur.

Sans `KILO_TRUST_PROXY=1`, le serveur croit que tous les visiteurs ont la même adresse : un inconnu qui essaie de faux
jetons administrateur pourrait alors vous bloquer pendant 15 minutes.

Changer `KILO_ORDER_TOKEN_SECRET` plus tard coupe tous les liens de suivi déjà envoyés.

## 5. Domaine et https

Dans Hostinger, reliez votre domaine (ou un sous-domaine, par exemple `boutique.exemple.fr`) à l'application et activez
le certificat SSL. Puis, dans un navigateur :

1. `https://<domaine>/health` doit afficher `{"status":"ok"}`.
2. Le journal de l'application doit contenir `PostgreSQL ready, migrations applied`.
3. `https://<domaine>/boutique/` affiche la boutique. Elle reste vide ou indique un magasin introuvable tant qu'aucune
   caisse n'a synchronisé.

Design system : `https://<domaine>/storybook/` (catalogue des composants de l'interface, à partir de la version 0.1.2).
**Décision provisoire** : cette page est **publique** (lecture seule, aucune donnée du magasin). Pour la masquer,
ajoutez la variable `KILO_STORYBOOK=0` et redéployez : l'adresse répond alors « 404 ».

Avec `KILO_HOSTED=1`, le serveur ne démarre pas si les variables de la base manquent. Contrôlez quand même la ligne du
journal : c'est elle qui prouve que la base est utilisée.

## 6. Associer une caisse

Depuis l'ordinateur du magasin (ce n'est pas sur Hostinger), demandez un code à usage unique. Dans les commandes
ci-dessous, remplacez `store-1` par votre identifiant de magasin s'il est différent (paragraphe 4).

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

### Vérifier que le serveur distingue les visiteurs

**Décision provisoire.** La valeur `KILO_TRUST_PROXY=1` n'est juste que s'il y a **exactement un** intermédiaire
(proxy) devant le serveur et que ce proxy ajoute l'adresse du visiteur à l'en-tête `X-Forwarded-For`. Cela n'a pas été
vérifié chez Hostinger. Si Hostinger place un CDN ou un second proxy devant votre application, il faut `2`. Si vous ne
savez pas, ces trois essais le montrent.

Faites-les après l'association. Le serveur n'affiche pas les adresses des visiteurs, on le constate donc par les
réponses. La commande envoie 11 faux jetons administrateur (remplacez seulement `DOMAINE`, ne mettez pas votre vrai
jeton) et affiche 11 nombres :

```bash
node -e "(async()=>{for(let i=0;i<11;i++){const r=await fetch('https://DOMAINE/admin/pairing-codes',{method:'POST',headers:{authorization:'Bearer faux'}});console.log(r.status)}})()"
```

1. Sur la connexion internet du magasin : dix fois `401`, puis `429` (cette connexion est refusée pendant 15 minutes).
2. Aussitôt, sur le même ordinateur et la même connexion, envoyez un faux jeton avec une adresse inventée. La réponse
   doit rester `429` :

```bash
node -e "fetch('https://DOMAINE/admin/pairing-codes',{method:'POST',headers:{authorization:'Bearer faux','x-forwarded-for':'203.0.113.7'}}).then(r=>console.log(r.status))"
```

3. Aussitôt, connectez l'ordinateur au partage de connexion d'un téléphone en 4G (Wi-Fi du magasin coupé) et relancez
   la première commande. La **première** ligne doit être `401` : les faux jetons d'une connexion ne bloquent pas
   l'autre.

| Résultat | Que faire |
| --- | --- |
| Les trois essais donnent le résultat attendu | La valeur est bonne. |
| Essai 3 : `429` dès la première ligne, ou essai 1 sans `429` final | Le serveur voit l'adresse d'un intermédiaire et non celle du visiteur : essayez `KILO_TRUST_PROXY=2`, redéployez, attendez 15 minutes et refaites **les trois** essais. |
| Essai 2 : `401` | La valeur est trop grande : un inconnu peut inventer son adresse et contourner le blocage. Revenez à la valeur inférieure. |

Si aucune valeur ne réussit les trois essais, n'ouvrez pas la boutique aux clients. Les commandes d'administration
restent refusées 15 minutes sur les connexions qui ont fait l'essai (un redéploiement remet les compteurs à zéro).

## 7. Sauvegardes

La possibilité de revenir en arrière dans l'offre gratuite de Neon est **courte** : elle ne remplace pas une sauvegarde.
Depuis l'ordinateur du magasin, téléchargez `kilo-server-<version>.zip` (**pas** l'archive `-hostinger`) de la même
version que le serveur, décompressez-la et, dans le dossier `kilo-server-<version>` :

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
2. Téléchargez `kilo-server-<version>-hostinger.zip` de la nouvelle version (paragraphe 2).
3. Dans hPanel, envoyez-le sur la même application et redéployez. Les variables sont conservées : vérifiez-le, dont `KILO_HOSTED=1`.
4. Contrôlez `/health` et le journal. Les mises à jour de la base s'appliquent seules au démarrage ; revenir à une
   version antérieure n'est pas prévu.

## 9. Limites et précautions

| Limite | Statut |
| --- | --- |
| Ce chemin n'est pas essayé de bout en bout chez Hostinger et Neon. Faites un essai avec de fausses données avant d'ouvrir la boutique aux clients. | **Décision provisoire** (post-MVP) |
| Neon gratuit : 1 Go de stockage et 100 « CU-heures » de calcul par mois (chiffres à vérifier sur leur site). Voir « Les CU-heures de Neon » ci-dessous. Quota épuisé ou stockage plein : la synchronisation et les commandes en ligne s'arrêtent (la caisse continue à vendre). | **Décision provisoire** (post-MVP) |
| RGPD : les données des clients (nom, téléphone, e-mail) sont stockées chez Neon (région européenne) et passent par Hostinger. Ce sont des sous-traitants à déclarer (registre des traitements, contrat de sous-traitance, information des clients). | **Décision provisoire** (post-MVP) |
| L'effacement automatique des anciennes coordonnées se fait au démarrage puis chaque jour, **seulement pendant que l'application tourne**. | **Décision provisoire** (post-MVP) |
| Les adresses `/admin/...` restent accessibles depuis internet (le kit VPS de `hosting.md` les bloque). Elles sont protégées par le jeton administrateur, et, après 10 mauvais jetons en 15 minutes depuis une même adresse, cette adresse est refusée (erreur 429) jusqu'à la fin de la période (exige la bonne valeur de `KILO_TRUST_PROXY`, paragraphes 4 et 6). Jeton long, jamais partagé ; en cas de doute, changez-le et redéployez. | **Décision provisoire** (post-MVP) |
| Les compteurs contre les essais répétés (connexions, commandes, jeton administrateur) sont en mémoire : un redémarrage les remet à zéro. | **Décision provisoire** (post-MVP) |

Le suivi de ces points (RGPD, essai de bout en bout, limites de Neon) est la ligne **M9-22** de la liste
`docs/plans/post-mvp-checklist.md`.

### Les CU-heures de Neon

Une « CU-heure » correspond à une unité de calcul (CU) allumée pendant une heure. La base ne consomme que lorsqu'elle
est éveillée, et une caisse allumée synchronise toutes les 15 secondes : elle l'empêche de se mettre en veille toute la
journée. À 0,25 CU, 100 CU-heures font 400 heures d'éveil par mois, soit environ **13 heures par jour**. Si Neon monte
à une taille supérieure, le quota part plus vite.

- Éteignez les caisses en dehors des heures d'ouverture.
- Les visites de la boutique en ligne la nuit réveillent aussi la base.
- Surveillez la consommation dans Neon, surtout le premier mois.

## 10. En cas de problème

Les journaux de l'application sont dans hPanel, sur la page de l'application Node.js (journaux d'exécution et de
déploiement).

| Ce que vous voyez | Cause probable et solution |
| --- | --- |
| `PostgreSQL ready, migrations applied: N` | Tout va bien. `N` vaut 0 après le premier démarrage. |
| L'application s'arrête au démarrage (code 1) avec un message en français et en anglais sur la base manquante | Une variable manque ou le redéploiement n'a pas été fait (paragraphe 4). |
| Un appareil bloque les autres (`429` partout), ou les essais du paragraphe 6 échouent | **Décision provisoire.** Le nombre de proxys devant le serveur ne correspond pas à `KILO_TRUST_PROXY` (`1` ou `2`) : refaites les essais du paragraphe 6. |
| Erreur `429` sur une adresse `/admin/...` | Trop de mauvais jetons depuis cette adresse : attendez la fin des 15 minutes, puis vérifiez le jeton et `KILO_TRUST_PROXY`. |
| `Setup mode` dans le journal | `KILO_HOSTED=1` manque, ou le serveur est antérieur à la version 0.1.1. **Corrigez tout de suite** : dans ce mode rien n'est conservé et l'installation du serveur est ouverte à qui lit le journal. |
| `password authentication failed` | Mauvais mot de passe ou mauvais compte dans l'adresse. |
| `permission denied for ...` | Une commande du paragraphe 1 manque, ou les deux adresses sont inversées. |
| Erreur `SSL` ou `connection is insecure` | L'adresse doit se terminer par `?sslmode=require`. |
| `SECURITY WARNING: The SSL modes 'prefer', 'require'...` | Simple avertissement : la connexion est chiffrée et le certificat vérifié. |
| Démarrage bloqué ou erreur de verrou, hôte contenant `-pooler` | Utilisez l'adresse directe (paragraphe 1, point 4). |
| `ENOTFOUND` | Nom d'hôte mal recopié. |
| `Cannot find package '@kilo/core'` | Mauvaise archive ou archive modifiée : envoyez le fichier `-hostinger.zip` tel que téléchargé (paragraphe 2). |
| `ERR_REQUIRE_ASYNC_MODULE` ou `ERR_REQUIRE_ESM` | Fichier d'entrée `app.cjs` (paragraphe 3). |
| Première page lente après une pause | La base Neon sort de veille : normal. |
