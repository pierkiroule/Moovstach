# Moovstach•°

Le looper de l'imaginaire. Make the impossible move.

## MoovCutter v0.3.1 — MobileSAM beta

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

**IA locale · 44 Mo** : sélectionnez l'option, attendez « IA prête »,
puis touchez un objet ou entourez-le approximativement. La première
utilisation télécharge les poids et le moteur WASM (~15 Mo non compressé).
Le navigateur peut ensuite réutiliser les poids en cache.
L'analyse de chaque image est locale et peut être lente sur mobile.
Le pinceau classique reste disponible et n'utilise pas ces modèles.

Modèles : [MobileSAM](https://github.com/ChaoningZhang/MobileSAM),
[export ONNX Comet3D](https://huggingface.co/comet3d/mobile-sam-onnx)
(Apache-2.0), poids vérifiés par SHA-256. Aucun fichier photo envoyé au réseau.
LaMa (reconstruction IA) n'est pas encore intégré.
Le fond est interpolé, et non reconstruit de manière sémantique.

Le laboratoire MoovCore reste accessible à /core-lab.html.

```sh
npm run build
npm run preview
```

Voir [SPEC.md](SPEC.md), [STATUS.md](STATUS.md) et [AGENTS.md](AGENTS.md).
