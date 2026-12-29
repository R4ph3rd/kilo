# Installer Kilo en 5 minutes

Ce guide est pour le responsable du magasin. Vous n'avez pas besoin de connaissances techniques : vous téléchargez un fichier, vous répondez à quelques questions, et la caisse est prête.

> **Version pilote.** Les premières versions de Kilo ne sont pas encore signées par un éditeur reconnu. Windows peut donc afficher un avertissement, expliqué plus bas. Certains points sont encore en cours de validation ; ils sont marqués **(provisoire)**.

## Ce qu'il vous faut

- L'ordinateur de la caisse principale, sous **Windows 10 ou Windows 11 (64 bits)**.
- Une connexion au réseau du magasin (câble ou Wi-Fi). Kilo fonctionne aussi sans réseau pour encaisser.
- Environ 5 minutes, et les réponses à trois questions : le nom du magasin, un code PIN de responsable, et le mode de départ.

Vous n'avez besoin de taper ni adresse Internet, ni mot de passe de base de données, ni code technique. Kilo installe lui-même le serveur du magasin et sa base de données.

## Choisir votre méthode

Il y a deux façons d'installer Kilo. Elles aboutissent au même résultat.

- **Méthode 1, la plus simple : le téléchargement.** Ouvrez la page <https://r4ph3rd.github.io/kilo/install/> sur l'ordinateur de la caisse et suivez les étapes 1 à 4 ci-dessous.
- **Méthode 2 : votre assistant IA.** Si vous préférez, copiez le texte d'installation dans votre assistant IA sur l'ordinateur de la caisse. Le texte est disponible sur la même page, avec le bouton **Copier le prompt**. Votre assistant vous montrera le script d'installation avant de le lancer, et vous demandera votre accord. Il ne lance rien sans votre réponse. **(provisoire : cette méthode est disponible une fois la première version publiée.)**

## Méthode 1 : le téléchargement, étape par étape

### Étape 1 : Téléchargez le fichier

Sur la page <https://r4ph3rd.github.io/kilo/install/>, cliquez sur le gros bouton **Télécharger Kilo pour Windows**. La page des versions de Kilo s'ouvre. Choisissez le fichier dont le nom commence par **Kilo-Installer** et finit par **windows.exe**.

Si le navigateur hésite à garder le fichier, choisissez **Conserver**.

### Étape 2 : Ouvrez le fichier

Double-cliquez sur **Kilo-Installer** dans le dossier **Téléchargements**.

### Windows a protégé votre ordinateur

Pour la version pilote, Windows peut afficher le message **« Windows a protégé votre ordinateur »**. C'est normal : l'éditeur n'est pas encore reconnu **(provisoire : fichier non signé)**. Si le fichier vient bien de la page officielle ci-dessus :

1. cliquez sur **Informations complémentaires** ;
2. cliquez sur **Exécuter quand même**.

Ne désactivez jamais l'antivirus, SmartScreen ni le pare-feu pour installer Kilo. Si vous n'êtes pas sûr que le fichier vient de la page officielle, arrêtez-vous et demandez de l'aide avant d'aller plus loin.

### Étape 3 : Répondez à la première question

L'installateur demande une seule chose :

- **Cet ordinateur est la caisse principale** : à choisir sur le premier ordinateur du magasin, celui qui reste allumé pendant l'ouverture ;
- **Caisse ou poste supplémentaire** : à choisir sur les autres ordinateurs. Ils rejoindront ensuite la caisse principale (voir « Ajouter une caisse ou un téléphone »).

Acceptez la demande d'autorisation de Windows. Attendez la fin de l'installation.

### Étape 4 : Répondez aux trois questions de Kilo

Sur la caisse principale, Kilo s'ouvre et pose trois questions.

1. **« Votre magasin »** : saisissez le **Nom du magasin**, puis l'**Adresse du magasin** (1 à 4 lignes, imprimées telles quelles sur les tickets). Cliquez sur **Continuer**.
2. **« Votre compte gérant »** : saisissez votre nom, puis un code PIN de 6 à 8 chiffres. Le code PIN vous est demandé deux fois, sous **Choisissez un code PIN** et **Confirmez le code PIN**. Cliquez sur **Continuer**.
3. **« Comment voulez-vous commencer ? »** : choisissez
   - **Magasin vide** pour un usage réel : vous saisissez vos propres produits. **Choisissez ce mode pour un magasin qui démarre vraiment.**
   - **Jeu d’essai vrac** ou **Jeu d’essai primeur** si vous voulez d'abord essayer avec une épicerie de vrac ou un primeur fictifs. Le magasin est alors rempli de ventes fictives. **Il ne pourra pas être vidé ensuite.** Kilo demande une confirmation avant de charger le jeu d’essai : le titre est « Charger le jeu d’essai « vrac » ? » (ou « primeur »), et le bouton **Charger le jeu d’essai**. Le magasin est alors marqué « magasin d’essai ».

Kilo prépare le magasin (un instant de patience : « Préparation de votre magasin… »). Quand l'écran **« Tout est prêt »** s'affiche, cliquez sur **Ouvrir la caisse**.

Si vous avez chargé un jeu d'essai, l'écran **« Tout est prêt »** affiche aussi la liste des **comptes d'essai créés**, avec leur nom, leur rôle et leur **code PIN**. Un avertissement indique : « Les codes PIN des comptes d’essai sont publics ». En effet, ils figurent dans le code source de Kilo, donc n'importe qui peut les connaître.

- Utilisez votre propre compte gérant pour travailler, et non un compte d'essai.
- Si le magasin doit servir en vrai, changez le code PIN de **chaque compte d'essai** : dans **Réglages**, section **Utilisateurs**, cliquez sur **Changer le code** à côté du compte, puis saisissez le nouveau code et cliquez sur **Enregistrer le code**. Kilo ne permet ni de désactiver ni de renommer un compte d'essai : changez son code.

Ne notez aucun mot de passe : Kilo n'en affiche pas. Gardez seulement votre code PIN de responsable.

### Étape 5 : Pensez à l'icône Kilo Serveur

Kilo installe aussi **Kilo Serveur**. C'est le programme qui garde le magasin en service. Il tourne en arrière-plan et démarre avec l'ordinateur.

Vous le retrouvez dans la **zone de notification**, en bas à droite de l'écran, à côté de l'heure. Si l'icône n'est pas visible, cliquez sur la flèche **^** pour afficher les icônes cachées. Un clic droit sur l'icône ouvre le menu :

- **Ouvrir Kilo Serveur** : affiche l'état du serveur ;
- **Arrêter et quitter** : arrête le serveur. Les autres caisses ne pourront plus se synchroniser tant qu'il est arrêté. Ne le choisissez que si vous le savez.

Dans la fenêtre Kilo Serveur, l'option **Démarrer avec l’ordinateur** permet de choisir si le serveur démarre seul à l'allumage.

## Le réseau doit être « Privé »

Pour que les autres appareils rejoignent la caisse principale, le réseau du magasin doit être **Privé** dans Windows. Windows le classe parfois comme « Public » :

1. ouvrez **Paramètres**, puis **Réseau et Internet** ;
2. cliquez sur les **propriétés** de votre connexion ;
3. choisissez le type de profil réseau **Privé**.

Gardez la caisse principale allumée pendant l'ouverture. Sans elle, les autres caisses continuent d'encaisser, mais elles ne se synchronisent pas.

## Ajouter une caisse ou un téléphone

Vous pouvez relier une deuxième caisse, un poste de gestion ou un téléphone. Il faut le code à 6 chiffres.

**Sur la caisse principale** (avec le compte gérant) :

1. ouvrez **Réglages** ;
2. cliquez sur **Ajouter un appareil** ;
3. choisissez **Caisse**, **Poste de gestion** ou **Téléphone** ;
4. cliquez sur **Afficher le code**. Un code à 6 chiffres s'affiche en grand, avec le temps restant : **Valable encore …**

Le code ne vaut que **10 minutes** et **une seule fois**. Si le temps est écoulé, cliquez sur **Nouveau code**.

**Sur le nouvel appareil** (même réseau que le magasin) :

1. ouvrez Kilo, puis cliquez sur **Rejoindre un magasin** ;
2. dans **« Quel magasin ? »**, Kilo cherche le magasin sur le réseau et le propose. Choisissez-le ;
3. saisissez un nom pour l'appareil, par exemple « Caisse 2 » ou « Bureau » ;
4. dans **« Tapez le code »**, saisissez le code à 6 chiffres, puis cliquez sur **Rejoindre**.

Pour un **téléphone**, vous pouvez aussi scanner le QR code affiché dans **Ajouter un appareil** avec l'application Kilo du téléphone.

## Mises à jour

Kilo vérifie chaque jour s'il existe une nouvelle version. Vous pouvez aussi vérifier à tout moment dans **Réglages**, section **Mises à jour**, avec le bouton **Rechercher une mise à jour**.

Si une version est disponible, Kilo affiche **Nouvelle version disponible : …** :

- **Installer maintenant** : Kilo télécharge la version, la vérifie, puis s'installe. Il se ferme quelques minutes. Les ventes en attente sont conservées.
- **Plus tard** : rien n'est installé.

Ces règles s'appliquent :

- Kilo ne s'installe jamais pendant un ticket ouvert.
- Sans connexion Internet, rien ne se passe : la caisse continue de fonctionner.
- Windows peut demander l'autorisation de l'administrateur à chaque mise à jour **(provisoire)**. Acceptez-la.

Le bandeau de mise à jour n'apparaît pas sur l'écran de vente. Il s'affiche dans les autres sections, pour le responsable.

## Où est la sauvegarde ?

Kilo fait une **sauvegarde automatique** chaque jour sur la caisse principale. Dans **Réglages**, la ligne **Sauvegarde automatique** indique la date de la dernière sauvegarde et le dossier utilisé. Juste après l'installation, elle indique que la première sauvegarde va être faite.

- Le dossier est dans les données de Kilo Serveur, sur cet ordinateur : `%APPDATA%\fr.kilo.serveur\backups`. Pour l'ouvrir, faites **Windows + R**, tapez `%APPDATA%\fr.kilo.serveur\backups`, puis validez.
- **Pour l'instant, les sauvegardes restent sur cet ordinateur.** Elles ne sont pas copiées ailleurs automatiquement **(provisoire : sauvegarde hors de l'ordinateur et restauration, à définir)**.
- Les sauvegardes ne sont **pas encore chiffrées** **(provisoire : chiffrement à valider)**. Protégez l'accès à l'ordinateur de la caisse.
- Ne supprimez pas ce dossier. Kilo ne supprime aucune donnée : les anciennes sauvegardes sont déplacées dans le sous-dossier `anciennes`.
- Si la ligne indique que la dernière sauvegarde a échoué, vérifiez l'espace libre du disque de l'ordinateur principal.

## En cas de problème

**Kilo Serveur n'est pas démarré.**
Message : « L’application Kilo Serveur ne répond pas. Vérifiez qu’elle est ouverte sur cet ordinateur. »
Ouvrez Kilo Serveur depuis son icône dans la zone de notification (menu **Ouvrir Kilo Serveur**). Puis cliquez sur **Démarrer le serveur**. Au premier lancement, patientez une minute : « Kilo Serveur démarre, patientez un instant… ».

**Le code est refusé.**
Message : « Code refusé : mal saisi, expiré ou déjà utilisé. Demandez un nouveau code. »
Vérifiez les 6 chiffres. Si le code a plus de 10 minutes ou a déjà servi, cliquez sur **Nouveau code** sur la caisse principale, puis reprenez.

**Trop d'essais pendant l'installation.**
Message : « Trop d’essais. Réessayez dans {minutes} min. » (le chiffre à la place de `{minutes}` indique le délai, en général 15 minutes).
Attendez le délai indiqué, puis recommencez. Ne refaites pas des essais à répétition.

**Trop de tentatives pour rejoindre un magasin ou ajouter un appareil.**
Message : « Trop de tentatives. Réessayez dans {minutes} min. » (le délai est en général de 15 minutes).
Attendez le délai indiqué, puis recommencez avec le code à 6 chiffres en cours de validité, ou demandez un **Nouveau code** sur la caisse principale.

**Aucun magasin trouvé.**
Message : « Aucun magasin trouvé sur le réseau. Saisissez son adresse. »
Vérifiez que le nouvel appareil est sur le réseau du magasin, que la caisse principale est allumée et que son réseau est « Privé ». Cliquez sur **Actualiser**. Si rien n'apparaît, cliquez sur **Saisir l’adresse**, puis tapez l'adresse de la caisse principale, qui est affichée dans **Réglages**, **Ajouter un appareil** (par exemple `192.168.1.20:3000`).

**Autre problème.** Notez le message exact affiché à l'écran et contactez la personne qui a installé Kilo pour le magasin. Ne désinstallez pas Kilo et ne supprimez aucun dossier : vos données sont conservées.
