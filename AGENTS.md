# Moovstach — règles de développement

- Lire STATUS.md et SPEC.md, puis seulement les modules concernés.
- Une couche à la fois, sans refonte ni code jetable. Préserver les API et les tests existants.
- Le noyau src/core ne dépend ni du DOM, ni du rendu, ni du stockage.
- Toute modification du format JSON exige une migration explicite et des tests.
- Favoriser le local-first, le modelage tactile, les boucles continues et les shaders légers.
- Parcours actif : Découper, Coller, Animer, Monter. Rendu classique sans data-moshing ; pas de modification des originaux.
- Éviter les dépendances tant qu'elles n'apportent pas un bénéfice démontré.
- Lancer npm test avant chaque commit. Actualiser STATUS.md en quelques lignes.
- Ne pas déployer ni ajouter une nouvelle couche sans demande explicite.
