# Moovstach•° — Faites rêver vos photos !

Atelier de photocollage surréaliste, statique et animé. Automatiser la
technique, jamais l'imagination. Les photos restent dans le navigateur.

## v0.6 — Découper · Composer · Animer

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

L'image + et l'image − partagent les coordonnées de leur source lors de
l'insertion. Chaque instance peut être recomposée et animée séparément.
La répartition d'alpha est exacte ; l'alpha compositing standard peut laisser
un raccord antialiasé lorsque les deux matières sont superposées.

WebGL requis. Réserve et projet en mémoire. La cicatrisation généralisée des
vides non recouverts, l'harmonisation, la sauvegarde et l'export restent
les prochains incréments. L'IA locale est optionnelle et sa vitesse dépend
de l'appareil. Le laboratoire MoovCore reste accessible à /core-lab.html.
