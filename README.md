# DreamMosh•° — Faites rêver vos photos !

Atelier de photocollage surréaliste, inspiré du stop-motion papier, statique et animé. Automatiser la
technique, jamais l'imagination. Les photos restent dans le navigateur. Le cadre de composition est vertical 9:16 (360 × 640 unités), adapté aux stories.

## v0.8.3 — Découper · Composer · Animer

Node 20.19+ ou 22.12+.

```sh
npm ci
npm test
npm run dev
npm run build
```

- **Découper** : importer une photo, lasso/toucher, sélection magnétique par
  couleur ou MobileSAM local (facultatif, téléchargement ~44 Mo + moteur
  WASM). Corriger avec le pinceau et la gomme, puis valider. La réserve
  reçoit les deux matières complémentaires (+ et −), sans modifier la source.
- **Composer** : toucher une matière de la réserve pour l'ajouter. Déplacer,
  superposer, pincer, tourner ou modeler. Magnétisme de proximité des centres,
  duplication, ordre des plans et suppression des instances.
- **Animer** : choisir un clip et enregistrer le mouvement. Les boucles
  gestuelles interpolées et sous-clips du moteur MoovMosh sont conservés.
  Le maillage déformable, le sillage et les quatre styles restent disponibles.
  Cadence artistique 4/8/12/30 i/s : le Looper conserve le geste enregistré.
- **Liant Mosh** : matière interstitielle créée par les pixels des clips,
  sous les fragments et les réparations. Actif par défaut dans Composer et
  Animer, trois styles (Mosh, Sillage, Aquarelle), un curseur, mode Sans.
  Les couleurs et textures se rencontrent dans une diffusion multi-échelles,
  et les poses passées forment le sillage. Les contours des pièces sont
  adoucis sans modifier les sources, avec un fondu renforcé sur les photos
  rectangulaires. La propagation globale couvre tout le cadre, sans
  papier apparent, même à intensité nulle. Sans désactive le liant.
  Le liant reste indépendant de la sélection.
- **DreamHeal** : sélectionner un négatif dans Composer ou Animer, puis choisir
  Sans, Naturelle, Onirique ou Dynamique. Le moteur prépare un donneur local
  à partir des seuls pixels restants et dessine la réparation sous les contenus
  photographiques, afin que les objets opaques la masquent. Le mode dynamique
  suit le déplacement du complément positif si présent. Aucun modèle génératif.
- **Annuler/rétablir** : historique borné des gestes et des découpes de la session.

L'image + et l'image − partagent les coordonnées de leur source lors de
l'insertion. Chaque instance peut être recomposée et animée séparément.
La répartition d'alpha est exacte ; l'alpha compositing standard peut laisser
un raccord antialiasé lorsque les deux matières sont superposées.

WebGL requis. Le liant utilise trois textures de 90 × 160 pixels et une
pyramide de diffusion décroissante jusqu’à 1 × 3. Plus de recherche
radiale ni de carte Jump Flooding. Une petite palette et un masque de
fondu (≤192 px) par matière sont calculés une seule fois ; aucune lecture
GPU vers CPU par image. Les pièces restent en haute résolution. Le liant
actif couvre le cadre entier. Sans conserve le contour original. Réserve et projet en mémoire. La cicatrisation des négatifs est approximative ; elle prolonge la matière
visible, sans reconstruire un arrière-plan réel caché. Le sillage des
sous-clips v0.5 reste distinct. Harmonisation, bibliothèque, caméra,
masques animés, sauvegarde et export restent les prochains incréments. L'IA locale est optionnelle et sa vitesse dépend
de l'appareil. Le laboratoire MoovCore reste accessible à /core-lab.html.
