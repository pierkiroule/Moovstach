# Statut — 2026-12-30
## v0.10.4 — DreamDirector : voyager dans l'univers
- **Cadres** : on dessine un rectangle sur l'univers, il mémorise un centre et
  un zoom (`DreamFrame {id, transform, styleId}`). Outils Dessiner / Déplacer /
  Tout le champ, plus Monter/Descendre (l'ordre est le récit) et Retirer.
- **Styles** : huit presets partagés (Contempler, Explorer, Plonger, Flotter,
  Rêver, Souvenir, Métamorphose, S'éveiller). Un style = des nombres (poids de
  contemplation, dérive, enveloppe, vernis), jamais un shader compilé.
- **Caméra** : la caméra est l'inverse du cadre — une transformation du
  conteneur racine. Zoom interpolé en logarithme, positions lissées, dérive
  nulle aux bords de chaque contemplation. Aucun moteur 3D, aucune scène
  dupliquée.
- **Réalisation automatique** : le parcours est calculé une seule fois quand
  les cadres ou les styles changent ; chaque contemplation garde un plancher,
  les trajets se partagent le reste selon la distance et le saut de zoom.
- **Raccords** : enveloppe `sin(π·p)²`, nulle pendant les contemplations,
  qui module le vernis (halo, diffusion, douceur, grain) et l'intensité du
  liant pendant le voyage.
- **Boucle et format** : tout repose sur la phase universelle ; le dernier
  trajet ramène au premier cadre. Document v4 (`dream`), migration automatique
  depuis v2 et v3, validée par tests.
- Vérifié en Chromium réel (dev puis production GitHub Pages) : 3 cadres
  (zooms 1,43 / 6,55 / 3,67) posés au doigt puis parcourus, mouvement
  inter-images 95,2 puis 73,4 (0 à l'arrêt), 60,5 img/s en rendu logiciel
  headless, export image 1080 × 1920 sans aucun pixel de guide, vidéo webm
  de 201 Ko, enregistrement puis rechargement conservant les 3 cadres.
- Export fidèle : l'image exportée pendant le voyage reprend la caméra du
  dernier rendu — cadrage sur la voiture pendant le voyage, photo entière à
  l'arrêt (deux fichiers comparés).
- 118 tests Node.
- Limites : pas de rotation de caméra (la vue n'a pas de canal d'angle), pas
  de redimensionnement/rotation d'un cadre existant, pas d'interpolation
  shader par style (seul le vernis global est modulé), pas de « film devenu
  source vivante », FPS mesurés en SwiftShader (pas sur téléphone).
## v0.9.3 — filtre onirique visible et vignettes traitées
- Les vignettes de la réserve reçoivent le grade (saturation, teinte, split-toning,
  noirs relevés) : on voit l'ambiance dès l'import, plus seulement au rendu.
- Le grade par défaut devient lisible : halo des hautes lumières, mise au point
  douce partagée avec le halo, grain argentique en tons moyens, split-toning
  chaud/froid franc. Mesuré sur une photo réelle, il relève les noirs, voile le
  ciel et ajoute du grain sans toucher la géométrie.
- Nouvelle ambiance « Sans filtre » pour comparer ou revenir à la source exacte
  (vérifié : pixel identique à l'image importée).
- Tous les réglages restent bornés et testés ; aucun pipeline ajouté.
## v0.9.2 — grade vintage par défaut

- Rendu par défaut « Rêve argentique » : chroma légère, contraste local (différence
  de luma sur 1,5 px source, borné par l'alpha), split-toning chaud/froid et
  noirs relevés. Le liant reçoit le même split-toning, donc champ et matières
  restent une seule unité picturale.
- Réglages bornés et testés (clarté ≤ 0,6, relevé ≤ 0,5, dominante −0,6…1) pour
  ne pas transformer les sujets en filtre générique.
- Aucun pipeline supplémentaire : mêmes uniforms pour les cinq ambiances.
- Validation : 80 tests Node, build Vite, export PNG 1080×1920 contrôlé à l'image
  sur une composition réelle (trois découpes approximatives superposées).
## v0.9.1 — moteur esthétique (P0)

- Périphérie organique : champ de distance double (profondeur intérieure,
  portée extérieure) par matière ≤192 px, érosion procédurale du bord et halo
  particulaire nourri par la photographie environnante. Le cœur garde
  l'identité du sujet ; plus de halo blanc ni de vignette rectangulaire.
- Coutures automatiques portées par le liant pleine frame : les bords du calque
  solide sont ré-échantillonnés avec un grain procédural, donc la matière des
  fragments voisins s'entremêle. Aucun espace blanc accidentel.
- Cinq ambiances (Rêve argentique, Songe liquide, Mémoire végétale, Mirage,
  Poussière de rêve) recombinent les mêmes uniforms ; champ `look` optionnel
  dans le document v2, migration et validation testées.
- Liant par défaut plus discret (0,55) pour préserver les sujets.
- Défauts réels corrigés après inspection à l'image : `uColor` jamais lié,
  alpha non prémultiplié, `smoothstep` à bornes inversées, fondu de bord photo
  appliqué aux découpes, couleurs du donneur perdues sous alpha zéro.
- Validation : 80 tests Node, build Vite, parcours complet dans Chromium
  headless (CDP) avec import, découpes approximatives, composition, boucle,
  son, bibliothèque, rechargement, PNG 1080×1920, WebM VP9 + Opus et projet
  `.daliloop` v2 sans référence orpheline.
- Limites : pinceau de flux (P1) non implémenté ; halo borné au quad de la
  découpe, les coutures venant du liant ; performance non mesurée sur Android.

## v0.9.0 — bibliothèque, son et exports

- DaliLoop•° remplace DreamMosh•° (titre, marque, paquet, statut).
- Scènes et médias conservés dans IndexedDB, réouverture et insertion d'une
  scène comme clip réutilisable, fichier portable `.daliloop` (document v2,
  migration v1 explicite).
- Piste sonore locale (fichier ou micro), réactivité par bandes, export PNG
  1080×1920, WebM d'une boucle avec son, export du projet.

- v0.8.3 : liant ultra fondu, diffusion multirésolution 90 × 160.
  Remplace Jump Flooding et rayons par six réductions GPU, neuf lectures
  par pixel final. Masque progressif précalculé par matière ≤192 px.
- Préserve portrait 9:16, source intacte, trois ateliers, Looper,
  cicatrisation et mode Sans (bords originaux).
- MoovCore et schéma JSON inchangés. Aucun export ni dépendance ajoutés.
- Validation : 61 tests Node, compilation Vite, navigateur mobile émulé.
  Les trois styles couvrent le cadre sans blanc, centre des pièces et
  source inchangés, réelle fusion des bords au chevauchement,
  phases p/p+1 identiques et mode Sans réversible.
- Reste : validation esthétique sur photos réelles et mesure de
  performance sur smartphone physique.
