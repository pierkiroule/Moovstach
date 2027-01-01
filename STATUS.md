# Statut — 2027-01-01
## DaliSearch — import visible
- Le champ Search et l'unique bouton Import restent côte à côte dans l'en-tête (deux lignes sur mobile), avec un compteur de sélection. Seule la galerie défile ; libellé Import (n), contrôle pendant la vérification PNG et l'écriture. Même action pour photos, formes et fichiers locaux.
## DaliSearch — import dans Fragments
- Les PNG déjà détourés deviennent directement des documents matière réutilisables, visibles aussitôt dans Library → Fragments (et non seulement Images). La scène active reste intacte ; insertion d'un acteur unique dans Stick/Loop.
- Identifiant stable par URL originale, dédoublonnage persistant, restauration explicite depuis la corbeille lors d'un nouvel import. Les anciens imports dans Images sont conservés et peuvent être réimportés comme fragments. Source/licence conservées.
## DaliSearch — galerie multi-source et téléchargement à la sélection
- Miniatures immédiates depuis les résultats des API ; l'original PNG est téléchargé et contrôlé seulement au toucher (signature et alpha). Les résultats découverts non vérifiés sont distincts et ouvrent leur source.
- Mint : catalogue JSON public CC0, recherche locale des noms/catégories, rendu réaliste priorisé ; miniatures WebP et PNG distants sur demande, sans compte ni génération.
- Openverse : miniatures des autres banques indexées ; une confirmation explicite de la licence CC0 de la fiche originale permet l'import uniquement sur des domaines connus et si le PNG est accessible. Pixabay reste découverte seule. La provenance distingue licence fournisseur et confirmation utilisateur.
- Serper Images : adaptateur serveur facultatif, requête ciblée sur les banques, cache, clé serveur et garde-fou de quota. Nécessite un déploiement serveur et une clé ; pas actif sur Pages.
## DaliSearch — recherche de détourages
- Library → Search ouvre l'import existant, avec requête unique, sélection multiple et import PNG. Wikimedia Commons et Openverse (revérification des fiches Commons, OpenClipart CC0) en parallèle ; contrôle de signature PNG, pixels alpha, licence, doublons, cache borné.
- PurePNG, Mint, PngAZ, Pixabay, Clipart.Free, OpenClipart et Rawpixel : découverte via liens de recherche ciblés ; pas de scraping non autorisé. Connecteur Clipart.Free facultatif côté serveur Vercel, clé non exposée, non activé sur Pages.
- Les sources/URL/licences restent dans les métadonnées des images importées. Aucun LLM, GPU ou changement de format. Les sources sans licence/droit de redistribution claire restent hors import automatique.
## v0.29.0 — Neo Paper
- Identité papier/encre avec accents corail, vert, violet, cyan et jaune par atelier ; surfaces flottantes, états actifs identifiables, bibliothèque visuelle et astuces façon Post-it. Accueil aéré, mini-collage original à partir de trois photos CC0 locales, actions Learn et Start distinctes.
- Logo vectoriel moustache-ciseaux : deux lames articulées, coupe d’une partie du tracé, chute puis reconstitution. Animation finie de 3,4 s, rejouable, statique avec mouvement réduit ; favicon cohérent. Pas de nouvelle ressource externe, moteur et données inchangés.
- Validation : 214 tests Node et build Vite ; contrôle visuel des deux états du logo, test interactif mobile/desktop à réaliser.

## v0.28.0 — Apprendre en jouant
- Tutoriel FR/EN en 11 gestes réels : découper, soustraire, garder, composer, dupliquer, déplacer, boucler et découvrir Export. Aide accessible depuis l’accueil, le bouton d’aide et le menu projet ; consigne courte, mise en évidence des contrôles, progression à l’action réussie.
- Scène d’exercice distincte après sauvegarde de la scène ouverte ; photo CC0 locale et créations gardées dans Library. Pas d’ajout automatique au montage pendant l’exercice ; ajout/export restent explicites. Pause/reprise locale aux jalons enregistrés, reprise d’une sélection non validée depuis le début après rechargement.
- Astuces contextuelles Simple/Expert, dismissibles et réactivables. Pas de dépendance ni format de projet modifié. Validation : 209 tests Node et build Vite ; contrôle tactile/visuel non réalisé (Chromium local indisponible).

## v0.27.0 — Découpe cumulative
- Lasso, Shape, Brush, Smart selection et Local AI combinables sur le même masque Add/Subtract avant Done. Aperçu des formes repositionnable ; correction au pinceau avec taille réglable. Annulation locale par geste et effacement annulable. Une seule découpe enregistrée automatiquement à la validation, source inchangée.
- Masque commun jusqu’à 768 px, interpolation des masques détectés et contours anticrénelés. Aucun changement de format ni de dépendance ; la redécoupe directe dans Stick/Loop reste inchangée.
- Validation automatisée : 202 tests Node et build Vite ; contrôle interactif sur appareil tactile à réaliser.

## v0.26.0 — Une seule Library
- Cinq entrées visibles : Cut, Stick, Loop, Export, Library. Images, Fragments, Shapes, Scenes et Film dans un seul tiroir ; import photos/formes/projet et création de scène centralisés. Ajout multiple au film dans ce même tiroir. Les fragments sont ajoutés par toucher, sans quitter Loop ; les copies manuelles réutilisables restent en Expert.
- Renommage des scènes/fragments, retrait réversible des scènes/fragments vers Recently deleted, restauration ou purge explicite ; médias conservés jusqu’à purge. Images et formes retirables via un bouton Options visible, Undo disponible. Pas de modification du format de scène.
- Vignettes animées indicatives des effets en Simple ; réglages numériques en Expert, guide FR/EN mis à jour. Validation : 196 tests Node (dont cycle corbeille sur double IndexedDB), build Vite. Audit visuel limité par WebGL indisponible sur le navigateur distant ; Mobbin exige une formule payante.

## v0.25.0 — Export lisible
- Atelier film dédié : aperçu non recouvert, ordre visuel des scènes, bibliothèque à sélection multiple et réglages par scène en dialogue. Le premier film peut commencer avec la scène courante ; aucun ajout implicite à un film déjà enregistré.
- Play film commence au début après une modification ; Pause/Resume et curseur explicites. Un seul bouton Save video sélectionne MP4 ou WebM selon la prise en charge ; progression/cancel visibles. L’aperçu réduit ne dégrade pas la résolution d’enregistrement existante.
- Texte et transition accessibles en Simple, réglages fins en Expert ; bande-son facultative. Film enregistré localement après chaque modification, Clear conserve les scènes et reste annulable. Image/projet de la scène courante accessibles séparément, sans quitter Export (et toujours dans le menu Project de Stick). Aucun changement de format.
- Validation : 191 tests et build Vite ; encodage vidéo et interaction tactile réels restent à vérifier.

## v0.24.0 — Matières vivantes et modes
- Simple par défaut, Expert mémorisé par appareil ; mêmes scènes et commandes principales. Expert révèle timeline, caméra, découpe texte sur photo, vitesse et transitions.
- Text et Draw dans Cut/Stick/Loop. Dessin sur la scène en cours, y compris pendant sa lecture ; trace horodatée, affichage statique ou révélation en boucle. Créations autonomes enregistrées dans Library, instances de scène autosauvegardées.
- Effets contextuels sur les fragments : Typewriter, Wave, Scatter, Draw on, Draw & erase, Live Ink, Breathing, Pulse, Shimmer, Bloom, Drift. Réaction live du micro ou fichier, enveloppe de 64 niveaux par fragment sauvegardée pour la restitution dans le montage et Morph ; aucun enregistrement brut supplémentaire. Shader de révélation partagé.
- Document v6 : migration explicite v2–v5, données de tracé et effet facultatives. 185 tests Node, build Vite et compilation/link du shader OpenGL ES 3 (Mesa) réussis ; validation interactive mobile/desktop et esthétique des effets à réaliser.

## v0.23.0 — Prise en main simplifiée
- Libellés visibles avec les icônes, quatre étapes colorées et cibles tactiles agrandies. Library contextuelle, onglets accessibles, ajout de plans par vignette sans quitter Export.
- Cut visible sur les pièces dans Stick/Loop, poignées dans Stick, zoom et instruction contextualisée pour les photos. Panneau de découpe automatiquement visible ; réglages avancés contextuels, sauvegarde automatique conservée.
- Guide FR/EN actualisé ; formats de scènes et moteur inchangés. Validation automatisée : 181 tests et build Vite. WebGL interactif mobile/desktop à vérifier.

## v0.22.1 — Bibliothèque et contours
- Suppression explicite des fragments (bouton Delete et confirmation), sans minuterie ; les copies dans les scènes restent indépendantes. La liste ne disparaît plus pendant les lectures asynchrones.
- Masques de découpe jusqu’à 768 px au lieu de 192 : calcul d’après les dimensions réelles de la photo, anticrénelage sous-pixel et interpolation des anciennes grilles si redécoupées. Pas de changement de structure de document ; anciens masques conservés.

## v0.22.0 — Navigation tactile
- Raccourcis facultatifs : balayage des étapes, tiroir bibliothèque, glisser-déposer des fragments, menu radial, double-tap recentrage (ou entrée de groupe), alignement angulaire et duplication indépendante des scènes.
- Annuler/rétablir étendu aux plans et transitions du montage ; la piste audio reste gérée séparément. Découpes et scènes toujours sauvegardées automatiquement, sans nouvelle dépendance.

## v0.21.0 — Transition Morph
- Montage : transition organique entre deux scènes animées indépendantes, mêmes fragments ou non. Réglages Duration (0,5–5 s, défaut 3 s) et Fluidity, prévisualisation, titres non déformés, durée totale du film inchangée.
- Deux textures WebGL temporaires bornées à 2 MP chacune ; caches de poses à cadence artistique, shader déterministe, rendu commun aperçu/export. Aucune IA/dépendance, format de scène inchangé, réglages facultatifs du film rétrocompatibles.
- 171 tests Node et build Vite réussis ; compilation et mélange shader vérifiés sur OpenGL ES 3/Mesa. Validation Pixi dans le navigateur, encodage vidéo réel et fluidité physique mobile restent à effectuer.
## v0.20.0 — Looper gestuel direct
- Toucher une pièce ou sa vignette fige la pose affichée ; les poignées apparaissent. Un vrai déplacement enregistre automatiquement, le relâchement crée/remplace la boucle et relance la scène. Tap sans déplacement préserve les pistes ; Undo reste disponible.
- Vignettes masquées en bandeau horizontal, lecture/pause accessible sans ouvrir la timeline. Guide FR/EN actualisé ; aucun changement de moteur ni de format.
- 165 tests Node et build Vite réussis. Essai navigateur WebGL non réalisable dans cet environnement (Chromium indisponible) ; essais tactiles réels à effectuer.
## v0.19.0 — Sauvegarde automatique
- Scène courante mise à jour après chaque geste terminé, réouverte au démarrage ; palette active indépendante et persistante. Découpes validées conservées en bibliothèque ; export/montage attend la sauvegarde.
- Nouveau bouton + pour une scène, état de sauvegarde visible ; suppression explicite dans Library. Pas de changement de format ni de moteur ; médias existants réutilisés pour éviter les réencodages.
- Stockage local uniquement ; microphone direct non enregistré. Tests Node et build Vite réussis ; validation physique mobile et desktop à effectuer.
## v0.18.1 — Correctif rendu production
- Enregistrement explicite des extensions Pixi graphics, mesh et text avant Application.init pour préserver le rendu en build de production. WebGL seul (le fallback Canvas ne prend pas en charge les shaders Mesh personnalisés) ; message clair si indisponible.
## v0.18.0 — DaliCut
- Identité DaliCut, logo moustache-ciseaux statique, accueil aéré et guide FR/EN en liste.
- Navigation persistante Cut / Stick / Loop / Export, Library et Keep. Montage, titres, transitions et export vidéo dans Export. Interface anglaise.
- Format de projet et clés de stockage historiques conservés ; fichiers .dalicut et .daliloop lisibles. Aucun changement dans le moteur ni les masques.
- 156 tests Node et build Vite réussis ; validation physique tactile et encodage long à effectuer.
## v0.17.0 — Poignées, mouvements et titres de film
- Animer : sélection avec trois poignées tactiles (déplacer, tourner, dimensionner), utilisables au repos puis en enregistrement. Respect des masques, groupes et transformations héritées.
- Cinq mouvements automatiques convertis en pistes cycliques existantes, annulables ; aucun nouveau moteur de mouvement.
- Monter : titre par scène, position, coupe franche, fondu noir/blanc ou volet vers la suivante. Rendu Pixi commun à la prévisualisation et la capture vidéo ; montage local rétrocompatible.
- 155 tests Node réussis ; compilation Vite réussie. Validation tactile et encodage vidéo réel à effectuer.
## v0.16.0 — Identité et guide circulaire
- Accueil adaptatif : marque vectorielle animée originale, six gestes interactifs et accès immédiat à l’atelier ; guide réouvrable sans réinitialiser une création.
- Pictogrammes communs au guide et aux commandes compactes, libellés accessibles, états de lecture synchronisés et réduction des animations selon la préférence système.
- Style graphique coloré, aucune nouvelle dépendance, moteur, masques, stockage et export inchangés.
- 151 tests Node réussis, build Vite réussi ; contrôle visuel et tactile sur appareil réel à effectuer.
## v0.15.0 — La mallette de photocollage
- Sélecteur + Images : 36 photographies CC0 vérifiées via Commons, 6 familles, WebP locaux (1,81 Mo), 12 contours SVG originaux, import multiple et photo appareil. Aucun placement automatique.
- Palette escamotable : sources, fragments, formes. Toucher pour découper, glisser pour coller, appui long pour retirer ; réserves indépendantes IndexedDB.
- Découpe par forme déplacée, dimensionnée et tournée ; les fragments partagent l'original à travers des masques non destructifs. Style global des matières distinct du rendu de scène, cache par source et aperçus différés. Document v5 rétrocompatible v2–v4.
- Rendu et film partagent la texture stylisée ; libération explicite des textures de cache et des masques à la sortie. Service worker du build pour interface et matériaux hors ligne (IA SAM facultative non précachée).
- 148 tests Node réussis et build Vite réussi. Kernel 900 × 600 : environ 105–221 ms sur la machine de test. Vérifications tactiles, GPU et encodage vidéo long sur appareil réel à terminer ; déplacement indépendant de la texture après découpe non ajouté.
## v0.14.1 — Interface respirante
- Commandes flottantes compactes, transparence légère, scène dégagée et calques repliés par défaut ; réglages de cadrage et pièces dans Projet.
- Actions contextuelles indépendantes des menus ; pendant un geste réel, l'interface s'efface et revient au relâchement. Validation, erreurs et opérations en cours restent accessibles.
- Lecture du film depuis la barre compacte et fermeture automatique du montage au démarrage ; bouton de vue libre réversible, sans contour de sélection.
- 142 tests Node et build Vite réussis ; validation tactile et visuelle sur appareil réel à faire. Aucun changement de moteur ni de format.
## v0.14.0 — Quatre ateliers, film local
- Réserve de pièces et bibliothèque de scènes séparées ; actions principales directement accessibles, réglages propres à chaque atelier.
- Monter : scènes sauvegardées ordonnées, répétables, durée indépendante, lecture, bande-son globale, limite stricte 6 min, montage conservé localement.
- Export portrait en temps réel MP4 natif si disponible, WebM explicitement annoncé sinon. Aucun nouveau moteur ni dépendance ; format scène v4 inchangé.
- Tests Node et build Vite réussis ; validation physique mobile et encodage vidéo long à faire. La bande-son du film ne mélange pas les pistes réactives individuelles.
## v0.13.1 — Toile plein écran, menus escamotables
- Surface stable sur toute la fenêtre ; choix d'espace, outils, réserve et timeline en superposition, vue libre réversible.
- Guide de cadrage 9:16 et recadrage identique image/vidéo, sans étirement.
- 135 tests Node et build Vite réussis ; validation tactile et vidéo sur smartphone à faire.
## v0.13.0 — Découper, Coller, Animer
- Trois espaces distincts : découpe source et réserve persistante, collage de fragments et groupes, timeline des calques avec lecture et déplacement du curseur.
- Rendu classique sans liant, traînées, cicatrisation ou flux de pixels ; masques, boucles et documents v4 préservés.
- Tests Node et build Vite réussis ; validation tactile et visuelle sur appareil réel à faire.
## v0.12.1 — Ranger le fragment
- Import direct sans rangement de la photo brute ; lasso et détourage assisté d'une pièce rangent uniquement le fragment, sans les autres acteurs.
- Aperçu transparent, centrage sur le masque, liant sans repli sur la photo entière pour une matière découpée. Les boucles et le format v4 sont préservés.
- 131 tests Node et build Vite réussis ; validation tactile et visuelle sur smartphone à faire.
## v0.12.0 — Atelier en deux temps
- Composer : import direct, découpe, assemblage tactile, réserve et groupes ; lecture suspendue.
- Animer : sélectionner, enregistrer un geste, boucler, ranger, contempler. Retour libre à Composer sans perdre les boucles.
- Interface mobile allégée, outils secondaires contextuels. Noyau, shaders, stockage et format v4 préservés.
- 129 tests Node et build Vite réussis ; validation tactile sur smartphone à faire (Chromium local indisponible).
## v0.11.1 — Geste fractal
- Prélèvement d'une composition photographique avec ses descendants ; rejet des contours vides, pose figée pendant le lasso, retour à la manipulation directe.
- Sélection bornée au niveau actif, annuler/rétablir conserve le contexte ; ouverture d'une matière enregistrée sans écraser sa fiche.
- 125 tests Node et build Vite réussis. Test Chromium non exécuté : binaire local absent. Validation tactile et esthétique sur appareil réel à faire. Aucun changement de format ni de shader.
## v0.11.0 — Table fractale
- Un seul écran, réserve escamotable, menu de matière au toucher prolongé ou via bouton, projection sans outils. Les modes historiques restent internes.
- Ranger une branche conserve les ancêtres invisibles, les transformations, masques et champs de déformation ; insertion avec identifiants renouvelés. Bibliothèque IndexedDB existante, document v4 préservé.
- Découpe récursive des groupes : seuls les pixels sélectionnés et leurs chemins hérités sont copiés ; filiation remappée et pose courante utilisée.
- Navigation pan/pinch/molette, zoom borné et recentrage ; le liant reste calculé dans la fenêtre visible. La capture PNG suit cette fenêtre.
- Vérification : 120 tests Node, build Vite ; Chromium 393×873 : import, geste enregistré, LiveCut, rangement, insertion, entrée/sortie, navigation, PNG 1080×1920, JSON avec 5 acteurs dont 2 animés et 3 masqués, rechargement de la réserve.
- Limites : réserve vivante locale séparée du fichier projet, vignettes représentatives et non animées, caméra narrative antérieure inchangée, pas de mesure sur matériel mobile.
## v0.10.5 — consolidation : moins d'écrans, un vrai vernis
- **Un seul atelier** : l'onglet « Rêver » disparaît. Les cadres sont un outil
  d'Animer, comme Prélever, Gomme ou Texte (trois onglets au total). La lentille
  s'allume avec l'outil ou pendant la projection ; changer d'outil arrête la
  projection.
- **Les styles nomment de vrais presets** : c'était le vrai défaut de la
  v0.10.4 — `dream`, `silver`, `neutral` n'existent pas dans `PRESETS`, donc les
  huit styles retombaient silencieusement sur « argentique ». Ils pointent
  maintenant vers argentique, végétale, liquide, mirage, poussière, neutre, et
  un test refuse tout identifiant fantôme.
- **Le raccord n'est plus une inflation de vernis** : l'enveloppe `sin(π·p)²`
  gonflait halo/diffusion/grain à chaque trajet (effet numérique grossier).
  Elle est supprimée ; à la place, le vernis et le liant **s'interpolent entre
  les deux presets** du cadre quitté et du cadre atteint. `envelopeAt` et
  `transitionEnvelope` ont disparu du noyau.
- **Coût mesuré** : reconstruire un vernis coûte ~150 ms en rendu logiciel, donc
  l'interpolation est mémorisée et quantifiée en 16 paliers par trajet ; le
  calque de guides n'est plus redessiné pendant la projection.
- **Une seule porte d'invalidation** : les dix remises à zéro dispersées de
  `dreamPlan` passent par `invalidateDream`.
- **Perf, chiffres honnêtes** : l'atelier Animer tourne à **11–14 img/s** en
  rendu logiciel headless — y compris sur la v0.10.4 déployée, donc ce n'est
  pas une régression. La projection ajoute ~6–8 img/s dans les mêmes
  conditions. Le « 60,5 img/s » annoncé en v0.10.4 était un artefact de mesure :
  je le retire. Rien n'est mesuré sur GPU réel ni sur téléphone.
- Vérifié en Chromium réel : 3 onglets, panneau « Cadres » avec compteurs,
  3 cadres (Souvenir / Plonger / S'éveiller), mouvement inter-images 73 et 79
  (0 à l'arrêt), vernis moyen 199 → 211 entre deux cadres, export 1080 × 1920
  sans pixel de guide, rechargement conservant les cadres.
- 118 tests Node.
- Limites : toujours pas de rotation de caméra ni de redimensionnement d'un
  cadre posé, pas de récursivité « film → source vivante », pas de découpe
  ShapeCut/SymbolCut, ancienne paire positive/négative encore présente.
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
