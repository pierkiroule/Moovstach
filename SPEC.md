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
- Sélection par boîte englobante, ordre des fragments, duplication, suppression.
- Atelier tactile et souris, horloge toujours active; pas de capture de gestes.
- Vite pour le développement et la compilation; core-lab.html reste accessible.

## Couches suivantes (hors périmètre actuel)

3. MoovLooper (capture du
geste et overdub); 4. MoovCutter (sélection magnétique, inpainting);
5. Bibliothèque, UI et caméra; 6. Exports, persistance et PWA.
