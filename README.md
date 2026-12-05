# Aven Studio

Un espace de travail expérimental pour discuter avec des modèles d’IA, explorer le Web et travailler sur des projets depuis son ordinateur.

[Prise en main](#prise-en-main) · [Fonctionnalités](#fonctionnalités) · [Installation](#installation) · [Limites](#limites-importantes) · [Architecture](docs/architecture.md)

## Prise en main

1. Lancez Aven Studio et sélectionnez un modèle dans les paramètres. Vous pouvez ajouter un modèle GGUF local ou configurer un fournisseur cloud.
2. Créez une conversation. Associez-lui un dossier si l’agent doit travailler sur un projet.
3. Décrivez votre demande et consultez les actions et modifications proposées.

## Fonctionnalités

- Conversations avec modèles GGUF locaux et fournisseurs cloud configurés par l’utilisateur.
- Navigateur intégré, projets, terminal, revue des modifications et sous-agents.
- Recherche et téléchargement de modèles publics Hugging Face.
- Sur macOS : simulateur iOS, dictée et contrôle expérimental de l’ordinateur.

Les agents et leurs outils sont expérimentaux : vérifiez leurs actions et les changements proposés. Voir les [limites détaillées](#limites-importantes).

## Installation

| Plateforme | État |
| --- | --- |
| macOS Apple Silicon | Compilation locale disponible ; application non signée et non notariée. |
| Windows x64 | Prise en charge en cours de développement. Un installateur de test peut être construit avec les instructions ci-dessous ; il n’a pas encore été validé sur Windows. |
| Linux | Non pris en charge actuellement. |

### Windows x64 : compilation expérimentale

Installez Node.js 22, Git et les outils de compilation requis par `node-pty`, puis dans PowerShell :

```powershell
git clone https://github.com/Prod-bit/aven-studio.git
cd aven-studio
npm ci
npm run package:win
```

L’installateur est généré dans `release/`. La compilation télécharge une version CPU de llama.cpp et vérifie son empreinte SHA-256. Ce moteur CPU ne propose pas d’accélération GPU. Les builds automatisés Windows sont disponibles comme artefacts dans l’onglet Actions lorsque le workflow a réussi. Aucun installateur signé ou release Windows validée n’est encore publié. La dictée, le contrôle de l’ordinateur et le simulateur iOS sont propres à macOS et ne sont pas disponibles sur Windows. Les autres fonctions Windows doivent encore être vérifiées sur une machine Windows.

### macOS

Application macOS expérimentale pour travailler avec des modèles GGUF locaux, des fournisseurs cloud configurés par l’utilisateur et un navigateur Chromium intégré. Le catalogue interroge Hugging Face ; les modèles locaux utilisent llama.cpp sans clé API. Les modèles cloud nécessitent une clé et transmettent les requêtes au fournisseur choisi.

## Application macOS

La version Apple Silicon est créée dans `release/mac-arm64/Aven Studio.app`. Le moteur llama.cpp est inclus ; ni Node ni un serveur de modèles externe ne sont nécessaires pour l'utilisateur. Cette version locale n'est pas notariée par Apple et n'est pas encore une distribution publique.

Pour reconstruire : Node.js et npm sont nécessaires sur la machine de développement.

```sh
npm install
npm run package:mac
```

La première compilation télécharge une version précise de llama.cpp depuis sa publication officielle et vérifie son SHA-256. `npm run app` lance la version de développement.

## Utilisation

Une conversation peut démarrer sans projet ; le menu dans le composeur permet de l'associer à un dossier, et plusieurs conversations peuvent partager un projet. Dans **Paramètres → Explorer**, recherchez en direct un dépôt Hugging Face public et installez un fichier GGUF entier, ou ajoutez un fichier existant sans le recopier. Les modèles MLX reconnus par LM Studio peuvent être utilisés via son moteur local lorsque la commande `lms` est installée. Aven détecte aussi les GGUF dans la bibliothèque LM Studio, le cache Hugging Face, les dossiers de modèles Bionic connus et les dossiers ajoutés dans les paramètres. Un modèle présent uniquement dans Bionic n’est pas garanti utilisable par le moteur LM Studio : ajoutez son dossier GGUF si nécessaire. Les fichiers externes ne sont ni copiés ni supprimés par Aven. Choisissez un modèle instruct compatible tool calling : la qualité des tâches dépend de ce modèle et de ses ressources mémoire.

Les tâches actives sont enregistrées par étapes. Après un redémarrage inattendu, les tâches actives sont reprises automatiquement par défaut ; une action dont le résultat est inconnu n'est pas rejouée automatiquement. Une tâche arrêtée volontairement reste en pause et peut être reprise manuellement. L'agent peut planifier une attente, qui reprend après un redémarrage, et rechercher ses observations archivées. L'exécution se met en pause si la même action est demandée plusieurs fois de suite sans progrès apparent. L'option de lancement à la connexion macOS est désactivée tant que l'utilisateur ne l'active pas. Ce mécanisme ne garantit pas une exécution ininterrompue sur plusieurs jours : l'application et l'ordinateur doivent être disponibles et la fenêtre de contexte du modèle est limitée.

Dans **Paramètres → Général**, le mode hors ligne désactive les recherches web et les services Internet intégrés tout en conservant les projets, modèles et services locaux. L’accès à Internet est rétabli dès que cette option est désactivée. Les commandes autorisées dans le terminal conservent leurs propres accès.

Dans **Paramètres → Apparence**, la taille du texte, le thème, l’opacité et l’image de fond sont configurables. Dans **Paramètres → Navigateur**, choisissez le moteur de recherche et le mode hors ligne. Les réponses affichent les titres, listes, tableaux et blocs de code ; les tableaux et le code peuvent être copiés séparément, et les blocs de code avec un langage indiqué bénéficient de la coloration syntaxique.

L’interface propose des surfaces translucides en clair et sombre, et une image de fond locale configurable. Les sélecteurs de projet et de modèle sont intégrés à l’interface ; un projet peut être renommé sans renommer son dossier.

Les onglets du navigateur principal utilisent un même profil local persistant ; chaque sous-agent dispose de son propre profil et de sa propre vue. Les cookies persistants survivent à la fermeture de l'application ; les cookies de session et la durée de connexion restent soumis aux règles des sites. Les données de conversation et le profil navigateur restent sur la machine.

## Sous-agents et modèles

L’agent principal peut déléguer des sous-tâches ; le panneau **Sous-agents** permet aussi d’en créer, de suivre leurs étapes, de les arrêter, de les reprendre et de consulter leur résultat. Les sous-agents ont des contextes et navigateurs distincts, mais partagent les mêmes permissions de projet. Le moteur local traite les demandes d’inférence par une file : plusieurs sous-agents actifs ne signifient pas nécessairement plusieurs générations simultanées. Après une interruption, une action au résultat inconnu doit être vérifiée avant d’être répétée.

Le guide de l’Explorer propose des recherches selon l’usage et indique un ordre de grandeur fondé sur la taille du fichier et la mémoire totale du Mac. Ce n’est pas une garantie de compatibilité : la mémoire réellement disponible, le contexte et le modèle choisi comptent aussi. Vérifiez la fiche du modèle, son appel d’outils et sa licence.

## Limites importantes

L'agent peut rechercher le Web via le navigateur intégré, lire une page par portions et enregistrer dans un nouveau fichier du projet une image publique HTTPS PNG, JPEG ou WebP. Les images existantes ne sont remplacées qu’à la demande, après sauvegarde locale de l’original ; les URL avec redirection ne sont pas encore prises en charge. L'agent et le navigateur sont expérimentaux. L'exécution autonome de commandes est désactivée par défaut ; elle peut être autorisée dans les paramètres de permissions. Les commandes tournent avec les droits du compte utilisateur, et le repérage des commandes sensibles reste heuristique. L’agent et les sous-agents peuvent lire et modifier les fichiers du projet sélectionné. Une confirmation avec aperçu est demandée par défaut avant chaque création ou modification de fichier texte ; elle peut être désactivée dans **Paramètres → Permissions**. Les aperçus longs sont tronqués. Les fichiers remplacés sont sauvegardés localement. Ne confiez à Aven que des dossiers adaptés à la tâche. L’agent lit le DOM, certains attributs accessibles et les composants Shadow DOM ouverts, puis utilise des clics et saisies simples. Avec un modèle local compatible et son fichier mmproj, il peut aussi recevoir une capture du navigateur. Il ne dispose pas d’un arbre d’accessibilité complet ni de Playwright/CDP ; les capacités visuelles des modèles cloud ne sont pas automatiquement détectées. Les heuristiques d'actions sensibles ne constituent pas une garantie de sécurité : évitez les comptes et opérations sensibles. Les pages peuvent contenir des instructions malveillantes. Les modèles et fichiers téléchargés ont leurs propres licences.

Les paramètres permettent de connecter un serveur MCP HTTP compatible ; chaque appel à ses outils exige une confirmation. La reconnexion est manuelle après redémarrage. Les plugins installables, MCP stdio et authentification MCP, modèles privés ou conditionnels, GGUF découpés et permissions complètes ne sont pas encore implémentés. Les téléchargements interrompus reprennent lorsque le serveur fournit un identifiant de version fort et accepte les requêtes partielles ; sinon ils repartent du début. L'application n'est pas encore une alternative complète à un IDE d'agents mature.

Voir [les choix techniques](docs/architecture.md).


## Panneaux et contexte

Le panneau latéral propose le navigateur, les fichiers du projet, un terminal interactif, la revue Git des fichiers suivis et nouveaux, les ressources, les sous-agents et une vue du simulateur iOS. Chaque nouvel onglet de terminal ouvre un shell indépendant associé au projet ; un clic molette sur son onglet ou celui d’une page le ferme. Le terminal interactif dispose d’un shell propre au projet ; l’outil de commande autonome de l’agent est séparé et dépend de l’autorisation correspondante. Le simulateur nécessite les outils Apple installés. L’agent principal peut en capturer l’écran et transmettre l’image à un modèle vision compatible ; les sous-agents peuvent utiliser les commandes du simulateur disponibles.

Le panneau **Ordinateur** propose un contrôle macOS expérimental : l’utilisateur choisit un écran et autorise une seule conversation. L’agent peut demander une capture, lire les éléments accessibles et demander des clics, des défilements, des touches ou des saisies. Chacune de ces actions demande une validation ; le bouton Arrêter révoque la session. Les captures demandées peuvent être transmises au modèle cloud sélectionné. Les autorisations macOS d’accessibilité et d’enregistrement de l’écran sont nécessaires. Ce contrôle n’a pas encore été validé sur toutes les applications et ne prend pas encore en charge tous les gestes.

Dans **Modifications**, les éditions de texte récentes d’Aven peuvent être acceptées ou refusées après aperçu. Accepter conserve le fichier sans créer de commit ; refuser rétablit l’état précédant la dernière édition d’Aven, si le fichier n’a pas changé depuis. Les modifications réalisées par une commande de terminal ou un autre outil ne sont pas automatiquement attribuées à Aven et ne disposent pas de ce refus ciblé.

Le trombone ajoute des extraits de fichiers texte, le contenu d'un dossier ou des images au contexte. Les textes sont limités à 5 000 caractères au total. L’analyse d’image nécessite un modèle local vision pris en charge par llama.cpp et son fichier `mmproj` compatible à côté du modèle, ou un modèle cloud compatible ; les images sont conservées dans l'historique local.

La dictée utilise la reconnaissance vocale locale de macOS en français quand elle est disponible. L'autorisation du microphone et de la reconnaissance vocale est nécessaire. Le parcours complet avec microphone n'a pas encore été vérifié sur cette installation.

### Mettre à jour l’application installée sur ce Mac

Exécutez `npm run install:mac` depuis le dépôt. La commande construit la version locale et remplace `/Applications/Aven Studio.app`, sans conserver de copie de l’ancienne application après une installation réussie. Elle ne télécharge pas automatiquement les mises à jour GitHub : récupérez d’abord les changements du dépôt si nécessaire. Il n’existe pas encore de mise à jour automatique signée. Les sauvegardes de fichiers de projet éventuellement créées lors de modifications sont distinctes de la mise à jour de l’application.

Dans une conversation, `/goal objectif` conserve l’objectif et reprend les cycles jusqu’à ce que le modèle déclare l’objectif achevé avec une preuve indiquée. Cette preuve reste à vérifier : le modèle peut se tromper. `/loop 10m objectif` répète une vérification toutes les dix minutes (par défaut : cinq minutes) jusqu’à suspension. Ces fonctions nécessitent que l’application et la session Mac soient actives ; les erreurs permanentes et les blocages peuvent arrêter la tâche.
