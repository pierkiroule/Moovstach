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

## Couches suivantes (hors périmètre actuel)

2. Rendu final (PixiJS, import et manipulation); 3. MoovLooper (capture du
geste et overdub); 4. MoovCutter (sélection magnétique, inpainting);
5. Bibliothèque, UI et caméra; 6. Exports, persistance et PWA.
