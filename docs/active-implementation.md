# État de l’implémentation

Ce fichier décrit l’état du code et les validations connues ; il ne signifie pas que le paquet installé dans `/Applications` est à jour.

- Le terminal utilise xterm et node-pty. Le panneau Simulator et le navigateur sont intégrés à Electron.
- Les sous-agents disposent de contextes, d’états persistés et de navigateurs séparés. Leurs demandes d’inférence partagent une file. La délégation à un vrai modèle local a déjà été essayée ; un parcours démarrer, arrêter, reprendre et consulter le résultat a aussi été vérifié dans l’interface avec un moteur simulé.
- L’agent et les sous-agents demandent par défaut une confirmation avec aperçu pour les écritures de fichiers texte. Les commandes sont désactivées par défaut. Les confirmations des actions dans le navigateur et des commandes sensibles reposent sur des règles heuristiques et ne remplacent pas une isolation de sécurité.
- L’inspection du navigateur exploite le DOM, des attributs accessibles et les Shadow DOM ouverts. L’agent principal peut envoyer une capture à un modèle local avec projecteur vision ; le transfert a été vérifié avec un moteur simulé puis avec un modèle local Qwen2.5-VL 3B, qui a lu un mot affiché sur une page de test ; les deux premiers appels au navigateur étaient simulés dans cet essai.
- Le guide des modèles fournit des recherches et une estimation indicative à partir de la mémoire totale. La compatibilité et les performances réelles dépendent du modèle et du contexte.
- Les changements actuels doivent être reconstruits et vérifiés avant une éventuelle mise à jour de l’application installée. Les vérifications avec matériel et fournisseurs réels dépendent des appareils, modèles, comptes et permissions disponibles.
