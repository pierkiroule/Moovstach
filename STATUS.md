# Statut — 2026-12-30

- Couche 1 : MoovCore v0.1 inchangé (graphe, pivots, matrices, boucle, pistes, JSON).
- Couche 2 : MoovRenderer v0.2. PixiJS 8 + Vite, import local de photos,
  rendu récursif, sélection, déplacement, rotation, taille uniforme, pivot
  sans saut, duplication, profondeur et suppression. Interface mobile.
- Tests : 17 tests Node passés; compilation Vite réussie. Test Chromium
  en viewport mobile : import PNG, gestes souris, pivot, rotation, duplication,
  suppression, pause, pas d'erreur JS.
- Démarrer : npm ci, npm run dev. Ancien laboratoire : /core-lab.html.
- Limites : images et projet en mémoire uniquement; hit test rectangulaire,
  GIF importé en image fixe, aperçu réduit à 2048 px, original conservé en mémoire.
  Pas de test sur smartphone physique.
- Pas de découpe, de capture gestuelle, d'overdub, de stockage, d'export
  ni de version publique vérifiée. Prochaine couche : MoovLooper (capture cyclique).
- GitHub Pages : workflow de build/test/deploy ajouté; sélectionner GitHub Actions
  dans Settings > Pages si la source n'est pas encore configurée.
