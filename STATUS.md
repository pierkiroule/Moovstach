# Statut — 2026-12-30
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
