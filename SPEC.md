# DaliCut — Le photocollage vivant

Matière photographique vivante : sélectionner, modeler, boucler, imbriquer. Un MoovClip est une pièce ou un
groupe récursif, animé dans une boucle globale. Aucun serveur requis.

## Identité Neo Paper (v0.29.0)

- Habillage UI uniquement : papier clair, encre sombre, couleur propre aux cinq destinations, indicateur actif contrasté et cibles tactiles conservées. Accueil FR/EN avec mini-collage de données CC0 déjà présentes et accès Learn/Start distincts. Aucune modification du cadrage, des pixels exportés, du modèle de scène ou des fonctions existantes.
- Logo SVG original : deux mâchoires pivotent autour du rivet, le fragment de moustache est issu du même tracé par deux masques contigus et se détache lors de la fermeture. Retour complet en 3,4 s, lecture à l’ouverture et au toucher, pas de boucle continue. Respect du réglage système de mouvement réduit ; favicon statique.

## Apprentissage guidé (v0.28.0)

- Learn by doing démarre une scène d’exercice indépendante, depuis une photo CC0 locale, après écriture de la scène active. Les gestes de Cut, Stick, Loop et Export sont ceux de l’atelier existant. Les étapes avancent sur les événements de réussite ; la soustraction peut être passée et la fin ne requiert pas de modifier le film. Les créations d’exercice restent dans Library ; Export n’amorce pas automatiquement le film pendant l’exercice.
- Tutoriel et astuces sont bilingues FR/EN, tandis que les commandes de l’atelier restent internationales. Les préférences, astuces vues et jalons de reprise sont locaux, indépendants du document de scène. Une sélection non validée est temporaire ; les fragments/scènes persistés sont les jalons de reprise après rechargement. Pas de nouvelle dépendance.

## Découpe cumulative (v0.27.0)

- Dans Cut, un masque temporaire unique à la résolution de la source (768 px max) accepte plusieurs gestes et outils successifs : lasso, forme, pinceau, segmentation intelligente et IA locale. Add utilise une union de couvertures ; Subtract retire la couverture de l’opérande. L’aperçu des formes est ajustable avant Apply shape ou Done.
- Undo/Redo de sélection indépendants des modifications de scène ; Clear reste annulable. Une analyse asynchrone annulée ne peut pas écraser le masque accepté. Done crée et enregistre le fragment final, sans modifier la photographie. La sélection temporaire est réinitialisée au changement de source ou à la sortie de Cut.

## Ergonomie universelle (v0.26.0)

- Une Library commune à tous les ateliers : cinq filtres Images / Fragments / Shapes / Scenes / Film. Importation centralisée ; New scene dans Scenes. Export utilise la sélection multiple de ce même panneau. Les images et formes s’ajoutent par toucher, ou sont ouvertes dans Cut pour découpe. Les fragments et scènes peuvent être renommés ou placés dans une corbeille locale, qui conserve les médias jusqu’à suppression permanente explicite. Le film courant reste unique.
- Simple : préréglages illustrés par mouvement, Expert : réglages détaillés. Sauvegarde automatique conservée. Les copies réutilisables de pièces composées restent disponibles dans More en mode Expert.

# Matières créatives (v0.24.0)

- Text et Draw émettent des ressources transparentes autonomes, comme les fragments photo. Cut ne modifie pas la scène ; Stick ajoute une pièce statique ; Loop ajoute une pièce à révélation temporelle. L’horodatage normalisé et la durée du geste sont conservés dans le document v6. Les anciennes versions v2–v5 sont migrées sans transformation des scènes.
- Une texture de temps est fabriquée à la demande (768 px max) ; le shader de collage commun applique apparition et déformation, y compris en montage et transition Morph. Les effets ne remplacent pas les pistes de mouvement.
- Le son actif pilote les fragments réactifs en direct ; un cycle de 64 niveaux bornés est conservé dans leur effet et rejoué sans microphone en montage. Les données acoustiques brutes ne sont pas ajoutées au document. Simple/Expert ne modifie pas les données de création.

## Animation et montage enrichis (v0.17.0)

- Poignées tactiles sur les pièces sélectionnées dans Animer. Au repos, elles modifient la pose sans écraser les pistes existantes ; en enregistrement, elles alimentent le Record Looper. Pas de poignées dans la projection ou l’export.
- Mouvements automatiques : flotter, osciller, respirer, rebondir, tourner. Le préréglage remplace les pistes de mouvement de la pièce et est annulable.
- Chaque entrée du montage peut contenir un titre et une transition vers la suivante. Les anciens films utilisent coupe franche par défaut ; le fondu noir/blanc et le volet ne modifient pas la durée. Titres et transitions sont rendus sur le même canvas que la vidéo.

## Identité et initiation (v0.16.0)

- Accueil au premier accès de la session, six gestes expliqués en cercle ; entrée directe et guide réouvrable depuis l’atelier.
- Logo original animé en SVG/CSS, animation courte désactivée en mode mouvement réduit. Icônes partagées avec les commandes de l’atelier, cibles tactiles de 44 px et libellés accessibles. Aucun changement de format ni de moteur.

## Mallette de photocollage (v0.15.0)

- + Images ouvre une sélection multiple parmi six familles de six photos CC0 vérifiées, douze SVG et des fichiers locaux/appareil photo ; sélection sans placement dans la scène. Les sources CC0 optimisées sont dans public/materials et leur provenance dans src/materials/catalog.json.
- La palette escamotable sépare Réserve (sources), Fragments (clips enregistrés) et Formes. Toucher une source ouvre Découper ; glissement vertical vers la scène ajoute l'acteur, appui long affiche l'action de retrait/placement. Une forme peut être un acteur ou un emporte-pièce.
- Forme : placement direct sur la source, taille et rotation ; validation vers le masque de visibilité d'un clip indépendant réutilisant l'image d'origine. Le pivot automatique de l'insertion correspond au centre des pixels visibles.
- Style des matières : original, photocopie, cartoon, pop art, aquarelle, gravure, intensité 0–100 %. Traitement local de la texture et de l'aperçu avec alpha inchangé ; cache par source, aperçu 480 px puis texture définitive jusqu'à 1600 px. Aucun filtre de matière par frame. FX/couleurs de réalisation conservés à part. Le montage préchauffe les textures enregistrées des scènes.
- La réserve préparée locale (kind reserve, document vide de scène) contient uniquement ses sources, symboles disponibles et style. Le restaurer remplace la palette, pas les collages. Documents v5, migration v2–v4 vers Original et douze symboles disponibles.
- Service worker généré au build : les fichiers locaux de l'atelier et les 36 WebP sont précachés après la première connexion. Les ressources lourdes de l'ancienne IA optionnelle ne sont pas incluses. Aucun média utilisateur n'est envoyé.
- Les masques restent des textures de l'acteur, libérées avec son maillage ; les originaux normalisés ne sont jamais modifiés par les styles.

## Interface respirante (v0.14.1)

- Les commandes flottantes restent lisibles sur la photographie. La scène conserve son cadrage et sa taille pendant tous les gestes et changements de panneaux.
- Les commandes d'une pièce sont indépendantes du tiroir d'options. Le geste effectif masque le chrome, le relâchement le restaure ; une simple sélection ne provoque pas d'effacement. Les outils de validation ne se replient pas définitivement.
- Les calques sont repliés à l'entrée dans Animer. Monter s'ouvre si le film est vide, et se replie au lancement de la lecture ; l'export affiche toujours sa progression et son annulation.
- Le bouton de vue libre masque les menus et contours de sélection ; un bouton fixe permet le retour. Les commandes au repos s'estompent seulement si aucun panneau ou traitement n'exige l'attention.

## Export (v0.25.0)

- Aperçu portrait et séquence restent visibles ; le montage initial peut contenir la scène courante, mais revenir dans Export ne duplique pas les scènes. Sélection multiple ordonnée depuis la bibliothèque ; dialogue contextuel de durée/ordre/texte/transition. Les références aux scènes originales restent indépendantes.
- Lecture entière après sélection, reprise après pause, un bouton vidéo choisit un format réellement supporté. Le canvas reprend sa taille de rendu d’origine pour l’enregistrement ; la sortie reste bornée aux pixels réellement disponibles. L’image et le projet de la scène éditable peuvent être exportés séparément sans quitter le montage. Le film et ses scènes restent sauvegardés automatiquement, sans migration.

## Film (v0.14.0)

- Découper prépare les fragments ; Coller assemble ; Animer règle les cycles, mouvements, caméra et cadence ; Monter agence exclusivement les scènes enregistrées.
- La réserve locale ne mélange plus les scènes et les fragments. Une scène est rééditable et réutilisable plusieurs fois dans le film sans modifier sa boucle.
- Le film est une liste locale de références aux scènes et de durées en millisecondes (1 s minimum, 6 min au total), lue linéairement. Le rendu réutilise le même Pixi et les masques, sans data-moshing.
- Bande-son globale facultative, stockée localement. Pas de mixage automatique des sons de scène. Export vidéo portrait à cadence 30 i/s avec cadence artistique propre à chaque scène ; MP4 natif si pris en charge, alternative WebM distincte. Prévisualisation et export partagent la même horloge de film.
- Le document des scènes v4 reste inchangé. Le montage est indépendant, conservé par navigateur ; il référence les versions sauvegardées des scènes.

## Toile plein écran (v0.13.1)

- La surface de dessin occupe toute la fenêtre ; les menus de phase,
  les outils et la timeline se replient indépendamment en superposition.
- Le bouton de vue libre masque les menus sans perdre la sélection ni
  modifier le zoom. Une nouvelle proposition de découpe rend la validation accessible.
- Cadrage portrait central 9:16 partagé entre PNG et vidéo ; une ouverture
  de panneau ne redimensionne jamais le rendu.

## Atelier classique en trois espaces (v0.13.0)

- Découper : une photo source indépendante, contour modifiable, validation
  vers la réserve locale. Seul le fragment positif est stocké.
- Coller : insérer des fragments de la réserve, assembler et grouper
  les pièces en collages réutilisables.
- Animer : calques des collages au niveau actif, curseur temporel commun,
  sélection de piste et enregistrement des boucles indépendantes.
- Rendu classique : alpha et transformations, fond papier ; aucun liant,
  sillage, cicatrisation ou déplacement de pixels, y compris en export.
  Les filtres colorimétriques et déformations géométriques volontaires
  restent disponibles ; les anciennes données v4 restent lisibles.

## Correctif v0.22.1
- Le bouton Delete de la bibliothèque de fragments demande une confirmation unique et supprime la copie stockée, pas les instances collées.
- Les masques utilisent les pixels de la texture, jusqu’à 768 px, avec couverture sous-pixel. Les anciens masques sont conservés sans migration obligatoire ; des grilles différentes sont combinées en coordonnées UV après interpolation. Les anciennes versions ne savent pas lire les nouveaux masques supérieurs à 192 px.

## Réserve de fragments (v0.12.1)

- Importer place la photo sur la table sans remplir la réserve. Découper
  range une copie du fragment seul, avec son masque et ses éventuelles boucles.
- Le négatif reste sur la table ou interne à la paire. Les vignettes et
  le centrage des fragments suivent les pixels masqués, pas la photo source.
- Le liant utilise la capture masquée en repli pour une matière découpée.

## Atelier en deux temps (v0.12.0)

- Composer : photos directement sur la table, découpe, assemblage tactile,
  réserve et imbrication. La lecture des boucles est suspendue.
- Animer : toucher une pièce, enregistrer un geste, relâcher pour boucler ;
  lire, mettre en pause, contempler ou exporter. Ranger une pièce animée
  reste possible. Le retour à Composer conserve les boucles.
- Un seul canvas et un seul document. Les outils secondaires sont
  contextuels ; les réglages globaux restent dans Projet. Le noyau,
  les shaders et le format du document restent inchangés.

## Consolidation du geste fractal (v0.11.1)

- Le prélèvement s'applique à une matière complète, même si elle possède
  à la fois ses pixels propres et des enfants animés. La pose et les
  déformations géométriques du parent sont héritées, jamais doublées.
- Le lasso mémorise la pose affichée et suspend la boucle pendant son tracé.
  Un contour vide ne crée pas de matière. Au relâchement, le clip prélevé
  est sélectionné à son niveau et prêt à être manipulé ; la lecture reprend
  si elle était active.
- La sélection et la liste sont limitées aux enfants directs du niveau
  ouvert. Le contexte extérieur reste visible mais ne capte plus le
  toucher. Annuler/rétablir restaure aussi le niveau d'édition.
- Les masques, la photographie et le format du document v4 restent
  compatibles. Aucun nouveau shader ni aucune dépendance.

## Table fractale (v0.11)

- Un seul espace de montage ; outils contextuels Découper, Animer, Ranger, Entrer, puis retour au parent.
- Les matières vivantes se rangent comme documents v4 indépendants dans la bibliothèque locale ; une branche capturée conserve les ancêtres invisibles (masque nul) nécessaires à ses transformations et à son modelage. Une insertion remappe les identifiants et ne rasterise pas la branche.
- La navigation est indépendante de la caméra narrative ; coordonnées monde non bornées, zoom borné, liant calculé dans une texture logique de la fenêtre visible, pas dans une texture infinie.
- Les modes photo-source et enregistrement restent internes à la table. Pas de nouveau framework, schéma ou dépendance.

## Couche 0 — LoopActor et LiveCut (v0.10)

- Un seul objet universel : le **LoopActor**. C'est un MoovClip enrichi de champs
  optionnels : phase locale, sourceId (filiation LiveCut), sourceMode
  (extract ou duplicate), mask, holes, erase, matter. Photographie, fragment,
  fragment animé, groupe, région prélevée, clone et composition sont des acteurs.
- Les masques sont **non destructifs** : bitmap 8 bits, 768 px au maximum depuis v0.22.1 (192 px pour les anciennes versions),
  encodé en base64 pur (identique en Node et dans le navigateur), exprimé dans
  l'espace pixel de la ressource photographique. Aucune copie de pixels.
- `mask` = matière visible, `holes` = découpe (extract), `erase` = gomme.
  La visibilité effective vaut mask ∧ ¬holes ∧ ¬erase. La gomme et la découpe
  s'additionnent ; le masque visible n'est jamais confondu avec un trou.
- **LiveCut** : prélever une région crée un acteur enfant qui partage la même
  photographie et le même espace de masque, composé avec ce que la source montre
  encore. `extract` perce la source, `duplicate` la laisse intacte. L'enfant
  hérite de l'animation de sa source par la hiérarchie, et peut être prélevé à
  nouveau : la chaîne est récursive et bornée par la taille des masques.
- `sourceId` ne peut désigner qu'un ancêtre : le graphe reste acyclique par
  construction. Groupement, dégroupement et clonage remappent les identifiants ;
  une source interne suit le clone, une source externe est conservée quand le
  parent reste ancêtre, et retirée lors de l'insertion d'une scène étrangère.
- **Dégrouper** recompose la matrice du groupe dans chaque enfant (translation,
  rotation, échelle, miroir) et replie les pistes du groupe : translation et
  rotation s'ajoutent, échelle se multiplie, la phase se décale.
- Document v3 : validation explicite de la phase, de la filiation et des masques ;
  migration v2 → v3 et v1 → v3 sans perte de scène.
- **Découpe de conteneur sans texture intermédiaire** : le contour est projeté
  dans le repère de chaque feuille (matrice inverse), seules les matières
  touchées sont clonées avec leur animation, les originales reçoivent un trou
  dilaté. Un groupe animé se découpe donc sans rendu de sous-arbre.
- **Bords dissous** : dans le shader commun, le seuil du masque dérive avec un
  bruit procédural uniquement sur la bande de transition, et les miettes
  échantillonnent la photographie partagée. Aucune passe supplémentaire.
- **Coutures** : les trous sont dilatés (`seamRadius`) pour que les périphéries
  se chevauchent ; la suture est granulaire, jamais une ligne de coupe.
- **Pinceau de flux** : champ vectoriel 64×64 par acteur, borné dans [-1,1],
  encodé en base64, versionné. Le shader décale les UV de
  `champ × amplitude × sin(2π·phase)` : déplacement périodique, local, sans
  particules ni solveur. L'offset est exactement nul en phase 0 et 1.
- **Découpoir typographique** : le mot est rastérisé une fois en masque alpha
  (Canvas 2D, `fillText`), puis traité comme n'importe quelle découpe. Le
  découpoir se déplace, tourne et se redimensionne par matrice, sans
  rastérisation. Trois issues : prélever, évider, séparer par graphème.
  `fitFontSize` rapetisse le mot plutôt que de le tronquer.
- **Réalisation (DreamDirector)** : des cadres ordonnés sont un *outil* de
  l'atelier Animer, pas un atelier de plus. Un cadre retient un centre et un
  zoom ; la caméra est son inverse, donc une transformation du conteneur
  racine sur la phase universelle. Le parcours est précalculé, pondéré par la
  distance et le zoom, avec un plancher de contemplation. Les huit styles
  nomment des presets existants et s'interpolent réellement d'un cadre au
  suivant. Document v4.
- Limites assumées : ShapeCut, SymbolCut et les FX universels ne sont pas
  encore implémentés ; l'ancien découpage photo (paire positive/négative)
  coexiste encore avec LiveCut ; la caméra ne tourne pas et un cadre ne se
  redimensionne pas après coup.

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
- Atelier tactile et souris, horloge indépendante du rendu.
- Vite pour le développement et la compilation; core-lab.html reste accessible.

## Couche 3 — MoovMosh et looper (v0.5, remplace le parcours MoovCutter)

- Lasso libre ou sélection circulaire au toucher, sans segmentation IA.
  Masque antialiasé à bord progressif et source intacte. La sélection devient un enfant MoovClip.
- REC automatique après sélection : un doigt tire localement la matière
  (Papier : déplacement rigide), deux doigts tournent et redimensionnent.
  Élastique/Liquide : étirement non uniforme. Pivot interne uniquement.
- Champ de déplacement 5×5 à interpolation douce, maillage 12×12.
  Gradient borné (<1) pour éviter le repli et conserver l’inversion tactile.
  L’excédent du geste devient translation ; le point saisi suit le doigt.
  Déformation héritée récursivement et inversée pour le lasso/picking.
- Capture en pistes MoovCore existantes + champ de forme externe,
  rééchantillonnage ~30 Hz, lissage et fermeture progressive. Période proche de la durée du geste, quantifiée en
  subdivisions entières de la scène ; les autres clips continuent à jouer.
- MoovMosh : champ donneur calculé une fois sur une prévisualisation ≤480 px
  par propagation de la texture visible hors masque. Patch ancré dans le repère
  parent et limité à l'empreinte originale. Shader GPU WebGL, décalage UV
  directionnel selon la transformation, diffusion et variantes Papier,
  Élastique, Liquide, Mosh. Un maillage de sillage étire aussi la matière
  entre l’origine et le fragment déplacé. À la pose initiale, les patches
  disparaissent.
- Pas de feedback cumulatif ni de modification des images originales ; le
  rendu est déterministe pour chaque phase. Pas de modèle ML actif.
- Les effets sont propres au clip et en mémoire ; schéma MoovCore inchangé.
  Ancienne couche Cutter conservée hors du bundle actif pour réutilisation.
- Limites : lasso manuel, texture étirée plutôt que fond réel reconstitué,
  modelage limité par la stabilité du champ, pas de persistance des
  médias/FX/formes, WebGL requis.

## Suite

Évaluer le rendu sur téléphone réel, améliorer le modelage et les limites
des masques ; bibliothèque, effets supplémentaires, export et persistance.

## Direction v0.6 — Faites rêver vos photos !

Les étapes de création sont distinctes : Découper, Composer, Animer. Une
source photographique est un média immuable ; une matière est un média
dérivé ; un MoovClip est une instance réutilisable dans la composition.

- Découpage avec proposition manuelle, magnétique ou MobileSAM local
  réactivé et chargé seulement sur demande. Prévisualisation du masque,
  correction pinceau/gomme, validation explicite.
- Chaque coupe crée un positif recadré et un négatif de taille source.
  Alpha positif + alpha négatif = alpha source, RGB inchangé. Métadonnées
  de complément et coordonnées d'origine ; aucun changement de MoovCore.
- Réserve en mémoire indépendante de la scène, insertions multiples,
  déplacement, rotation, échelle, modelage, magnétisme de centres,
  duplication et ordre. Composer suspend le temps ; Animer utilise les
  mêmes clips et les pistes/maillages de v0.5.
- Cicatrisation : future passe sous les contenus opaques pour ne traiter que
  la matière vacante et non recouverte, avec modes naturelle, onirique et
  dynamique. Le MoovMosh existant reste disponible pour les sous-clips.
- Étapes suivantes : cicatrisation des négatifs, harmonisation facultative,
  composition réutilisable, IndexedDB, export PNG/GIF/WebM et PWA.
- Stack retenue : Vite et éditeur DOM existant, PixiJS WebGL, ONNX Runtime
  Web à la demande. Pas de migration React sans bénéfice mesurable.


## Direction v0.7 — DreamMosh, stop-motion surréaliste

- DreamHeal : pour une matière négative, calcul de l'alpha absent par
  différence avec sa source immédiate. Correction du compositing alpha
  sous le fragment négatif. Champ donneur ≤480 px, sans utilisation de
  la partie retirée, propagation locale et mélange texture/diffusion.
  Préparation au premier choix de mode, conservation en mémoire.
- Passe de rendu distincte derrière **toutes** les matières photographiques :
  un fragment opaque recouvre toujours la cicatrisation, quel que soit son
  ordre. Aucun effet hors du masque de découpe. Naturelle = texture fixe ;
  Onirique = modulation UV cyclique ; Dynamique = direction de déplacement
  relative du positif complémentaire le plus proche, ou du négatif animé.
  Le sillage historique des sous-clips reste distinct.
- Cadence globale 4, 8, 12, 30 i/s, 8 par défaut. Quantification de la
  présentation sur un nombre entier de poses par scène ; le temps et
  l'enregistrement gestuel restent continus, sans modification de MoovCore.
- Pinceau/gomme correctifs visibles pendant le geste, réversibilité d'un
  geste interrompu, annulation/rétablissement des modifications de session
  (16 états), sans recopier les images. Les médias non référencés par la
  réserve, la scène et l'historique sont libérés.
- Nom affiché DreamMosh ; dépôt et URL Moovstach inchangés.
- Suite : médiathèque locale de photographies libres, harmonisation, masques
  animés, DreamFX/DreamCam, sauvegarde IndexedDB, PNG/GIF/WebM.


## Direction v0.8 — Liant photographique dynamique

- Le liant est une couche globale optionnelle, entre le papier et toutes
  les pièces/réparations. Aucun changement de MoovCore, ni de schéma JSON.
- Cartographie RGBA des vrais masques/clips déformés, à 320 × 210 px ;
  huit directions de collecte bornée (≤112 px logiques), six distances.
  Les pigments sont les vrais pixels des matières ; la rencontre de
  directions opposées augmente la densité, les bords isolés n'émettent
  qu'une faible capillarité. Pas de calcul d'identifiants de clips ni de
  solveur de fluides : les cavités d'un même fragment peuvent aussi lier.
- Les fibres, bandes et déplacements UV varient selon le mode. Mosh :
  transport strié ; Sillage : mémoire accentuée ; Aquarelle : mélange doux.
  Une seule passe de génération à demi-résolution, puis sprite sous les
  matières haute définition ; textures GPU réutilisées, aucun readback.
- Mémoire cyclique : trois poses passées évaluées par le moteur existant
  (fenêtre ≤620 ms et ≤24 % de la scène), pondérées et re-projetées. Pendant
  un geste, interpolation vers la pose d'origine. Aucun feedback cumulatif,
  donc la phase détermine le rendu hors manipulation directe.
- Le liant global est activé dans Composer/Animer (Mosh, 70 % par défaut).
  Mode Sans, intensité, annulation et rétablissement. Découper et
  DreamHeal restent indépendants. Aucun liant enregistré dans les médias.
- Limites : matière stylisée plutôt que reconstruction ; le rendu ne
  simule pas encore l'advection physique. La portée est volontairement
  locale. Performance et appréciation esthétique à valider sur téléphone réel.

## v0.8.1 — Liant intégral

- Le liant actif devient **opaque sur toute la scène** dès qu'une matière
  existe, y compris les grands espaces et les bords. Le mode Sans et la
  scène vide gardent le papier. L'intensité à zéro réduit les effets sans
  désactiver le remplissage.
- Une carte donneuse GPU (160 × 105) encode les coordonnées de la matière
  la plus proche par Jump Flooding (deux textures alternées, neuf sauts).
  Les textures sont transportées et étirées vers les zones éloignées,
  avec coordonnées déformées par des fibres cycliques. La collecte locale
  et la mémoire de v0.8 restent superposées à cette extension.
- Une texture de référence et sa palette calculée une fois sur 32 × 32
  servent de secours si tous les fragments quittent le cadre ou si un
  donneur est trop petit pour la carte. Pas de relecture GPU par image.
- Les matières opaques restent intactes, le rendu reste déterministe.
  Extension stylisée : les frontières de régions peuvent être visibles
  (volontairement pour Mosh), et aucune reconstruction réaliste promise.

## v0.8.2 — Cadre portrait

- Scène fixe 9:16, 360 × 640 unités ; future sortie 1080 × 1920
  par facteur 3. Aucun changement de format MoovCore, ni d'export ajouté.
- Placement des sources et des deux pièces complémentaires par un même
  fit proportionnel 88 % du cadre ; magnétisme centré sur (180,320).
  Le cadre masque les portions de clips hors scène, sans les supprimer.
- Le liant conserve toutes ses passes : textures 180 × 320 et carte
  donneuse 90 × 160. Réserve tactile au-dessus de la scène, options sous
  la composition sur mobile ; cadre adapté à la hauteur de l'écran.

## v0.8.3 — Diffusion onirique frugale

- Remplace le Jump Flooding et les 48 recherches radiales par une pyramide
  de six moyennes RGBA prémultipliées, de 45 × 80 à 1 × 3. Le rendu du
  liant, la capture et la mémoire passent de 180 × 320 à 90 × 160.
  La contribution de chaque échelle est normalisée par son alpha et
  mélangée progressivement ; pas de frontière de région tranchée.
- Mélange de cinq échelles, détails de pixels, dérive périodique et deux
  échantillons de mémoire. Environ neuf lectures de texture par pixel de
  sortie au lieu d'au moins 48 dans le moteur antérieur ; aucune promesse
  de facteur d'accélération réel sans mesure sur téléphone.
- Fondu non destructif dans Composer/Animer quand le liant est actif :
  masque de distance interne calculé une fois par matière (≤192 px) ;
  marge large (14 % du petit côté) pour une photo rectangulaire, plus
  faible pour les positifs/sous-clips, fondu de contour alpha. Le shader
  multiplie le RGBA original, conserve le centre et la transparence.
  Le même masque nourrit la capture du liant. Découper et Sans utilisent
  le RGBA non modifié. Les ressources sont libérées avec la matière.
- Les contours de sélection rectangulaires deviennent quatre repères
  courts. Boucles déterministes, cadence, histoire et matériaux conservés.

### Sauvegarde automatique (v0.19)

- Une file sérialisée écrit après les gestes terminés (400 ms de temporisation), avec état visible et reprise des écritures échouées. Export, changement de scène et suppression attendent la sauvegarde.
- Une scène garde son identifiant ; le bouton + ouvre une scène vierge. La dernière scène active est restaurée au démarrage. La palette active est indépendante des scènes et conservée dans un document reserve interne, sans modifier le format v5.
- Les fragments validés restent indépendants en bibliothèque. L’utilisateur effectue le rangement lui-même. Les données restent sur l’appareil ; l’export projet permet de créer une sauvegarde transportable.

### Looper gestuel direct (v0.20)

- Dans Loop, tout toucher du canvas fige exactement la pose affichée, ou sélection directe via la bande de vignettes. Un tap reste figé ; Play reprend la lecture.
- Le déplacement supérieur à 7 pixels CSS ouvre un enregistrement à partir de la pose figée, à une ou deux touches ou avec poignées. Au relâchement, les pistes précédentes sont remplacées par une boucle fermée, le temps reprend ; annulation restaure les pistes, sans nouvelle sauvegarde pour un simple tap.
- Pas de bouton Record, le moteur existant et la sauvegarde automatique sont conservés. Le bandeau de calques reste disponible sans développer les réglages temporels.

### Transition Morph entre scènes animées (v0.21)

- Dans Export, transition sortante Morph avec durée 0,5–5 s (3 s par défaut) et fluidité normalisée 0–1 (0,65 par défaut). Les anciens montages gardent leurs coupes/fondus/volets ; les nouveaux champs du film sont facultatifs et validés, sans migration du document scène.
- Fenêtre centrée sur la jonction et bornée à la moitié de chacune des scènes, pas de chevauchement avec les transitions voisines ni de changement de durée du film. A continue après la jonction, B commence avant (temps local négatif ramené dans la boucle).
- Deux conteneurs Pixi indépendants avec caches de maillages et poses, deux RenderTextures au maximum 2 MP chacune, shader WebGL à champ cohérent de déformation et révélation. Les caméras, styles et cadences de chaque scène sont préservés ; textes fondus séparément. État de rendu temporaire libéré hors transition.
- Transition déterministe de pixels et non morphing sémantique ou correspondance d’objets : fonctionne entre scènes arbitraires. Pas d’IA, pas de pixels lus côté CPU pendant le rendu Morph. Prévisualisation, scrubbing et export vidéo partagent la même composition.
