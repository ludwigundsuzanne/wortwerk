# Wortwerk — vocabulaire allemand en répétition espacée

- `app.html` : l'application (FSRS-5, decks, lecture par chapitre). `tools/build_app.py` y injecte `data/*.json` → `index.html`, la page publiée comme Artifact (capacités : `db`, `user`, `downloads`, `sample`).
- `tools/extract_book.py livre.epub cand.json` : extrait le vocabulaire d'un EPUB par chapitre (simplemma + wordfreq).
- `tools/zweig_fr_*.txt` : traductions `clé|affichage|français` ; `tools/build_book_deck.py` les fusionne avec l'analyse.
- `tools/{wirtschaft,alltag,journal,literatur}.txt` : decks thématiques `affichage|français|exemple` ; `tools/build_theme_decks.py`.
- `tools/ids.py` : **ids de cartes stables**. Une carte garde son id tant que son texte allemand ne change pas ; insérer, retirer ou réordonner des lignes ne déplace plus l'historique de révision sur un autre mot. Modifier le texte allemand d'une ligne crée une nouvelle carte (l'ancienne est listée comme « retirée » par le script).

Dépendances : `pip install simplemma wordfreq beautifulsoup4 lxml`

## Données utilisateur

Stockées dans `localStorage` (`wortwerk.v1`) et, si l'Artifact a la capacité `db`, dans `data/users/<id>/p-<deck>` et `p-meta`.
Format rétrocompatible avec la v1 : champs ajoutés `deleted` (pierres tombales des mots perso supprimés), `u` (date de modification d'un mot perso), `settings.boost` (préparation de chapitre du jour), `log[jour].v/.a` (révisions et oublis, pour le taux de rappel).

## Tests

```
node tests/run.mjs          # parcours et logique dans Chromium (Playwright), faux runtime claude.use
python3 -I tests/test_ids.py  # stabilité des ids
```
