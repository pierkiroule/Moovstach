# Moovstach•°

Le looper de l'imaginaire. Make the impossible move.

## MoovCutter v0.3

Node 20.19+ ou 22.12+.

```sh
npm ci
npm test
npm run dev
```

Ouvrir http://localhost:5173. Importer une photo, sélectionner **Découper**,
choisir **Prélever** ou **Sur place**, puis peindre la zone à isoler.
Au relâchement, le fragment est créé avec son pivot et peut être déplacé.
Le magnétisme à zéro donne une découpe libre. Les images restent locales.
Le fond est interpolé, et non reconstruit de manière sémantique.

Le laboratoire MoovCore reste accessible à /core-lab.html.

```sh
npm run build
npm run preview
```

Voir [SPEC.md](SPEC.md), [STATUS.md](STATUS.md) et [AGENTS.md](AGENTS.md).
