# DaliCut — Cut. Stick. Loop. Export.

A local-first studio for surreal photo collage and animation, with a portrait canvas and an English interface. The quick guide is available in English and French.

- **Cut:** import multiple photos or choose local CC0 materials and original stencils. Cut with a lasso, shape, magnetic selection or optional local AI.
- **Stick:** assemble fragments and groups using touch or mouse; apply material filters.
- **Loop:** record continuous gestures, use transform handles or apply motion effects.
- **Export:** assemble kept scenes, add titles, transitions and a soundtrack; preview and export MP4 or WebM depending on browser support. Export the current scene as PNG or a project file.
- **Library:** local materials, fragments, shapes, kept scenes and saved palettes.
- **Keep:** save a scene or selected fragment on the device.

No new engine or storage format. Existing DaliLoop project files (.daliloop) remain readable; new files use .dalicut. Existing local storage keys remain unchanged. The optional local SAM model is not precached.

## Development

Node 20.19+ or 22.12+.

```sh
npm ci
npm test
npm run dev
npm run build
```

The MoovCore lab remains available at /core-lab.html. See SPEC.md and STATUS.md for implementation history.
