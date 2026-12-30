# Moovstach•° — Make the impossible move

Photocollages vivants : prélever, jouer, imbriquer. Un MoovClip est une pièce ou un
groupe récursif, animé dans une boucle globale. Aucun serveur requis.

## Couche 1 (MoovCore)

- Projet versionné {version, durationMs, roots}; 8 s par défaut, maximum 60 s.
- MoovClip : id unique, name, assetId optionnel (null pour un groupe),
  pivot local, transform, tracks, children ordonnés.
- Coordonnées en pixels, angles en radians. x/y donnent la position du pivot
  dans le repère parent. Matrice locale T(x,y) × R × S × T(-pivot).
- Chaque canal de transformation peut avoir une piste absolue. Clés triées
  dans [0,1), interpolation linéaire ou smooth, quatre paramètres spatiaux
  x/y/scaleX/scaleY et rotation. Les clés sont circulaires; les angles prennent
  le chemin court (plusieurs clés pour un tour complet).
- cycles entier positif et offset de phase par piste : compatible avec la
  boucle globale. Horloge indépendante du rendu, timestamps en millisecondes.
- evaluateScene retourne les matrices locales et mondiales en ordre parent/enfants.
- JSON validé à l'import/export (version, valeurs, doublons, graphe, pistes).
  Les références de médias sont réservées; aucun média binaire stocké ici.
- API publique via src/core/index.js. Les futurs moteurs consomment cette API.
- Interface de validation native, distincte du futur éditeur.

## Couche 2 (MoovRenderer)

- PixiJS 8 consomme evaluateScene; matrices mondiales, rendu ordonné et
  redimensionnement de la vue sans modifier MoovCore.
- ImageAssets : import local, texture de prévisualisation (2048 px maximum),
  fichier original conservé en mémoire et référence assetId stable.
- Manipulations statiques : déplacement, rotation, échelle uniforme et pivot
  déplaçable sans saut visuel; coordonnées converties dans le repère parent.
- Sélection par boîte englobante et contrôle alpha, ordre des fragments, duplication, suppression.
- Atelier tactile et souris, horloge toujours active; pas de capture de gestes.
- Vite pour le développement et la compilation; core-lab.html reste accessible.

## Couche 3 (MoovCutter)

- Analyse invisible à 480 px : filtre préservant les contours, segmentation
  type SLIC en régions connexes, propagation magnétique guidée par la couleur.
- Calculs lourds dans un Web Worker. Pinceau tactile, diamètre et magnétisme
  (0 = pinceau libre), aperçu orange du masque pendant le geste.
- Prélever : source inchangée. Sur place : extraction + reconstruction locale
  du fond par propagation des pixels voisins, sans IA générative.
- Masque adouci, fragment de même taille visuelle, pivot au départ du geste,
  aucune déformation. Retour automatique à Déplacer après extraction.
- Original conservé; six annulations de découpe en mémoire.
- Limites : segmentation non sémantique; fonds complexes et contours fins
  demandent encore des améliorations. Traitement sur l’aperçu 2048 px.
- Option IA locale : MobileSAM ONNX via un Worker WASM, chargement explicite.
  Un point ou un lasso approximatif produit des indications positives et
  négatives; le masque est extrait par le pipeline existant. L'encodage
  d'une image est réutilisé. Pinceau classique conservé.
- Poids MobileSAM : 44,4 Mo, cache navigateur et SHA-256 vérifié; moteur WASM
  d'environ 15 Mo non compressé, chargé à la demande. Aucun envoi de photo.
  LaMa et MoovReveal différés : reconstruction classique inchangée.

## Couches suivantes (hors périmètre actuel)

4. MoovLooper (capture du geste et overdub);
5. Bibliothèque, UI et caméra; 6. Exports, persistance et PWA.
