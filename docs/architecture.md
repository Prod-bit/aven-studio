# Architecture et état

- Electron et `WebContentsView` permettent d'intégrer Chromium et de partager le même profil persistant entre les onglets et l'agent. Le contenu distant est isolé de Node et du preload de l'application. Electron augmente la taille de l'application ; il est conservé ici pour la priorité donnée à Chromium et au contrôle visible. Les automatismes utilisent actuellement le DOM, pas Playwright/CDP ni la vision.
- Hugging Face est interrogé directement pour les dépôts et fichiers GGUF publics. Un téléchargement est d'abord écrit dans un fichier temporaire. Pas encore de vérification d'empreinte, reprise ou prise en charge des GGUF découpés.
- Le paquet macOS Apple Silicon inclut la publication officielle llama.cpp b12774 et sa licence MIT. `scripts/prepare-engine.sh` vérifie le SHA-256 de l'archive officielle avant extraction. Le processus d'inférence écoute uniquement sur loopback et utilise une clé éphémère. Le modèle sélectionné est chargé à la demande ; un seul est gardé en mémoire à la fois.
- Les serveurs MCP HTTP explicitement connectés fournissent leurs outils au modèle. Chaque invocation demande une confirmation ; aucune reconnexion automatique ni authentification de serveur n'est encore disponible.
- La boucle transmet les appels d'outils au navigateur et leurs résultats au modèle, avec un arrêt, une détection rudimentaire de répétition, des attentes planifiées et des points de reprise en JSON. Les tâches actives sont reprises au redémarrage sauf arrêt volontaire ; les anciennes observations sont archivées localement et interrogeables par l'agent. En cas d'interruption pendant une action, son résultat est marqué inconnu et l'action n'est pas rejouée automatiquement. L'historique ancien est tronqué dans les requêtes au modèle pour respecter le contexte, puis archivé lorsque la tâche devient longue ; il ne s'agit pas d'une mémoire durable résumée. SQLite et la concurrence multi-agents restent à construire.
- Les clics sensibles et la saisie dans les champs de mot de passe sont partiellement bloqués par heuristique ; cela ne constitue pas une frontière de sécurité fiable. Une politique de permissions et une défense approfondie contre les instructions issues du web restent nécessaires.

## Références et licences

- [Electron WebContentsView](https://www.electronjs.org/docs/latest/api/web-contents-view) et [sécurité](https://www.electronjs.org/docs/latest/tutorial/security).
- [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/LICENSE), licence MIT ; [serveur et tool calling](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md).
- [MLX LM](https://github.com/ml-explore/mlx-lm), [Browser Use](https://github.com/browser-use/browser-use) et [Fara](https://github.com/microsoft/fara), licences MIT : références étudiées, non intégrées.
- [UI-TARS Desktop](https://github.com/bytedance/UI-TARS-desktop), licence Apache-2.0, dépôt archivé : référence étudiée, non intégrée.
- [GGUF sur Hugging Face](https://huggingface.co/docs/hub/gguf). La licence d'un moteur ne couvre pas automatiquement les modèles : vérifier celle de chaque dépôt.

Les dépendances distribuées devront être réexaminées et leurs notices incluses avant la publication d'un binaire.
