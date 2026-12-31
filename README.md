# DaliCut — Cut. Stick. Loop. Export.

A local-first studio for surreal photo collage and animation, with a portrait canvas and an English interface. The quick guide is available in English and French.

- **Cut:** import multiple photos or choose local CC0 materials and original stencils. Cut with a lasso, shape, magnetic selection or optional local AI.
- **Stick:** assemble fragments and groups using touch or mouse; apply material filters.
- **Loop:** tap an object or its layer thumbnail to freeze the scene, drag or use handles to automatically record, and release to loop. Tap without moving retains the existing animation; a new gesture replaces it. Play resumes the frozen scene.
- **Export:** assemble automatically saved scenes, add titles, transitions (including Morph between unrelated animated scenes) and a soundtrack; preview and export MP4 or WebM depending on browser support. Export the current scene as PNG or a project file.
- **Library:** local materials, fragments, shapes, automatically saved scenes and saved palettes.
- **New scene (+):** start a fresh scene; the previous scene remains in Library. No manual save needed.

Changes are automatically saved on this device after each completed edit. Validated cuts, the active material palette and film edits are kept locally; the last scene reopens on launch. Library is where you delete or organize creations. Use portable project exports for backups or transfers. Live microphone input is not recorded.

Morph in Export → Text and transition has a duration (0.5–5 s, capped by neighboring scene lengths) and a fluidity setting. Both scenes keep their own looping motion; the shader warps their rendered textures, not individual fragments. Film duration is unchanged.

No new engine or scene storage format. Existing DaliLoop project files (.daliloop) remain readable; new files use .dalicut. Existing local storage keys remain unchanged. The optional local SAM model is not precached.

## Development

Node 20.19+ or 22.12+.

```sh
npm ci
npm test
npm run dev
npm run build
```

The MoovCore lab remains available at /core-lab.html. See SPEC.md and STATUS.md for implementation history.

Touch shortcuts: swipe across the top steps; swipe up on the bottom handle to open materials (down to close). Hold an object for quick actions, or right-click on desktop. Double-tap a group to enter it, or empty space to center the view. Drag a saved fragment onto the scene. The scene library offers independent copies; Undo/Redo also works for film shots and their presentation settings.
