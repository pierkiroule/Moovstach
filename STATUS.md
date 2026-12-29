# Statut — 2026-12-30

- Couche 1 : MoovCore v0.1. Graphe récursif, pivots, matrices héritées, horloge,
  pistes cycliques et JSON versionné implémentés.
- Tests : 9 tests Node passés (npm test). Interface de validation sans dépendance
  (npm run dev, http://127.0.0.1:5173).
- Choix : ES modules JavaScript, noyau indépendant du futur React/PixiJS.
  Les pistes sont absolues et uniques par canal; l'overdub viendra en couche 3.
- Limites : démo de formes, pas d'import photo, découpe, capture gestuelle,
  stockage des médias, export vidéo ou déploiement. Serveur HTTP vérifié; navigateur Chromium indisponible dans cet environnement, interface non testée visuellement.
- Prochaine couche : renderer, branché sur evaluateScene sans réécrire MoovCore.
