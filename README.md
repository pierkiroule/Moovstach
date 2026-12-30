# Moovstach•° — La photo à modeler

Une photographie, des doigts, un REC. Composez des boucles vivantes, imbriquées
et surréalistes. Tout reste dans le navigateur, sans IA ni serveur.

## v0.5 — MoovMosh, matière élastique

Node 20.19+ ou 22.12+.

```sh
npm ci
npm test
npm run dev
npm run build
```

Ouvrez http://localhost:5173. Importez une photo, touchez ou entourez une zone.
REC est automatiquement activé. Tirez localement la matière avec un doigt ; pincez et tournez
avec deux. Relâchez : la boucle se ferme et se répète. Sélectionnez une zone
dans un fragment pour imbriquer une autre animation. Le mode Élastique ou
Liquide autorise également un étirement non uniforme à deux doigts.

Papier, Élastique, Liquide et Mosh : maillage déformable à contours adoucis,
sillage photographique progressif et diffusion des textures dans l’empreinte
d’origine. Papier conserve un geste rigide. Les enfants héritent du modelage.
Le pivot est interne. Le fond n’est
pas reconstruit sémantiquement. Les images d'origine restent intactes.
Les gestes sont rééchantillonnés et lissés, avec un retour progressif.
La durée de la scène est commune ; chaque boucle se répète un nombre
entier de fois pour garantir la fermeture globale.

WebGL requis. Données et clips en mémoire, pas d'export ni de persistance.
Le laboratoire MoovCore reste accessible à /core-lab.html.
L'ancien code MoovCutter est conservé hors du parcours actif et du bundle.
