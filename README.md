# Aven Studio

Application macOS expérimentale pour travailler avec des modèles GGUF locaux et un navigateur Chromium intégré. Le catalogue interroge directement Hugging Face ; l'inférence utilise llama.cpp localement, sans abonnement ni clé API.

## Application macOS

La version Apple Silicon est créée dans `release/mac-arm64/Aven Studio.app`. Le moteur llama.cpp est inclus ; ni Node ni un serveur de modèles externe ne sont nécessaires pour l'utilisateur. Cette version locale n'est pas notariée par Apple et n'est pas encore une distribution publique.

Pour reconstruire : Node.js et npm sont nécessaires sur la machine de développement.

```sh
npm install
npm run package:mac
```

La première compilation télécharge une version précise de llama.cpp depuis sa publication officielle et vérifie son SHA-256. `npm run app` lance la version de développement.

## Utilisation

Une conversation peut démarrer sans projet ; le menu dans le composeur permet de l'associer à un dossier, et plusieurs conversations peuvent partager un projet. Dans **Paramètres → Explorer**, recherchez en direct un dépôt Hugging Face public et installez un fichier GGUF entier, ou importez-en un. Aven détecte aussi les GGUF dans la bibliothèque LM Studio, dans le cache Hugging Face et dans les dossiers ajoutés dans les paramètres. Les fichiers externes ne sont ni copiés ni supprimés par Aven. Choisissez un modèle instruct compatible tool calling : la qualité des tâches dépend de ce modèle et de ses ressources mémoire.

Les tâches actives sont enregistrées par étapes. Après un redémarrage inattendu, les tâches actives sont reprises automatiquement par défaut ; une action dont le résultat est inconnu n'est pas rejouée automatiquement. Une tâche arrêtée volontairement reste en pause et peut être reprise manuellement. L'agent peut planifier une attente, qui reprend après un redémarrage, et rechercher ses observations archivées. L'exécution se met en pause si la même action est demandée plusieurs fois de suite sans progrès apparent. L'option de lancement à la connexion macOS est désactivée tant que l'utilisateur ne l'active pas. Ce mécanisme ne garantit pas une exécution ininterrompue sur plusieurs jours : l'application et l'ordinateur doivent être disponibles et la fenêtre de contexte du modèle est limitée.

L’interface propose des surfaces translucides en clair et sombre, et une image de fond locale configurable. Les sélecteurs de projet et de modèle sont intégrés à l’interface ; un projet peut être renommé sans renommer son dossier.

Les onglets du navigateur utilisent un même profil local persistant. Les cookies persistants survivent à la fermeture de l'application ; les cookies de session et la durée de connexion restent soumis aux règles des sites. Les données de conversation et le profil navigateur restent sur la machine.

## Limites importantes

L'agent peut rechercher le Web via le navigateur intégré, lire une page par portions et enregistrer dans un nouveau fichier du projet une image publique HTTPS PNG, JPEG ou WebP. Les images existantes ne sont remplacées qu’à la demande, après sauvegarde locale de l’original ; les URL avec redirection ne sont pas encore prises en charge. L'agent et le navigateur sont expérimentaux. L'exécution autonome de commandes est désactivée par défaut ; elle peut être autorisée dans les paramètres de session. Les commandes tournent avec les droits du compte utilisateur, et le repérage des commandes sensibles reste heuristique. L'agent peut lire et écrire des fichiers texte dans le projet sélectionné ; ne lui donnez accès qu'à un dossier que vous souhaitez lui confier. L'agent lit le DOM et utilise des clics et saisies simples ; il ne possède pas encore Playwright/CDP, d'arbre d'accessibilité complet ni d'analyse visuelle. Les heuristiques d'actions sensibles ne constituent pas une garantie de sécurité : évitez les comptes et opérations sensibles. Les pages peuvent contenir des instructions malveillantes. Les modèles et fichiers téléchargés ont leurs propres licences.

Les paramètres permettent de connecter un serveur MCP HTTP compatible ; chaque appel à ses outils exige une confirmation. La reconnexion est manuelle après redémarrage. Les plugins installables, MCP stdio et authentification MCP, modèles privés ou conditionnels, GGUF découpés, MLX, téléchargements reprenables, terminal interactif complet, computer use, permissions complètes et multi-agent ne sont pas encore implémentés. L'application n'est pas encore une alternative complète à un IDE d'agents mature.

Voir [les choix techniques](docs/architecture.md).


## Panneaux et contexte

La barre supérieure propose le navigateur, les fichiers du projet, un terminal de commandes et le diff Git des fichiers suivis. Le terminal exécute une commande à la fois, sans shell interactif, et l'arrête après 120 secondes. Le menu ouvre aussi l'application Simulator d'Apple séparément ; le simulateur n'est pas intégré au panneau.

Le trombone ajoute des extraits de fichiers texte, le contenu d'un dossier ou des images au contexte. Les textes sont limités à 5 000 caractères au total. L'analyse d'image nécessite un modèle vision pris en charge par llama.cpp et son fichier `mmproj` compatible à côté du modèle ; les images sont conservées dans l'historique local.

La dictée utilise la reconnaissance vocale locale de macOS en français quand elle est disponible. L'autorisation du microphone et de la reconnaissance vocale est nécessaire. Le parcours complet avec microphone n'a pas encore été vérifié sur cette installation.

### Mettre à jour l’application installée sur ce Mac

Fermez Aven Studio, puis exécutez `npm run install:mac` depuis le dépôt. La commande construit la version locale et remplace `/Applications/Aven Studio.app`, en conservant une sauvegarde de la version précédente. Elle ne télécharge pas automatiquement les mises à jour GitHub : récupérez d’abord les changements du dépôt si nécessaire. Il n’existe pas encore de mise à jour automatique signée.

Dans une conversation, `/goal objectif` conserve l’objectif et reprend les cycles jusqu’à ce que le modèle déclare l’objectif achevé avec une preuve indiquée. Cette preuve reste à vérifier : le modèle peut se tromper. `/loop 10m objectif` répète une vérification toutes les dix minutes (par défaut : cinq minutes) jusqu’à suspension. Ces fonctions nécessitent que l’application et la session Mac soient actives ; les erreurs permanentes et les blocages peuvent arrêter la tâche.
