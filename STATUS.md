# Statut — 2026-12-30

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
