# Statut — 2026-12-30

- Couche 1 : MoovCore inchangé. Couche 2 : MoovRenderer v0.2 (PixiJS, import,
  manipulation, pivots, profondeur).
- Couche 3 : MoovCutter v0.3. Filtre de préanalyse, superpixels connexes,
  pinceau magnétique, aperçu du masque, extraction, inpainting local,
  pivot initial, six annulations. Worker, aucun service externe.
- Tests : 27 tests Node passés; compilation Vite. Chromium viewport mobile :
  import PNG, sélection tactile, extraction, reconstruction sur fond uniforme,
  déplacement, annulation des deux modes, aucune erreur JS.
- Démarrer : npm ci, npm run dev. GitHub Pages : workflow automatique
  sur main + déclenchement manuel. Laboratoire : /core-lab.html.
- Limites : pas de segmentation sémantique, inpainting approximatif sur
  fonds complexes; traitement de l'aperçu 2048 px, original File en mémoire.
  Pas de test sur smartphone physique, ni de persistance.
- Prochaine couche : MoovLooper (capture gestuelle cyclique et overdub).
