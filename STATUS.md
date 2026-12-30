# Statut — 2026-12-30

- Couche 1 : MoovCore inchangé. Couche 2 : MoovRenderer (PixiJS, import,
  manipulation, pivots, profondeur).
- Couche 3 : MoovCutter v0.3.1. Pinceau magnétique classique + mode MobileSAM
  beta (toucher ou lasso approximatif). Encodage local réutilisé par image,
  poids 44,4 Mo inspectés et vérifiés, cache facultatif, WASM en worker.
  Extraction, pivot au départ du geste, inpainting classique, six annulations.
- Tests : 33 tests Node, compilation Vite. Chromium mobile émulé : poids
  ONNX authentiques, photo de véhicule, extraction tactile d'une roue et
  lasso, déplacement, cache d'encodage; pas d'erreur JS.
  Analyse initiale 13–26 s en WASM dans cet environnement; non testé sur
  téléphone physique. Le test browser utilisait les poids vérifiés locaux.
- Aucune photo envoyée. Modèles hors dépôt, téléchargement seulement après
  activation de l'IA. Les fonds complexes restent approximatifs.
- Prochaine étape : évaluer la précision et la rapidité sur smartphone,
  puis LaMa/MoovReveal et MoovLooper. Pas de persistance.
- GitHub Pages : workflow automatique sur main + déclenchement manuel.
