# Wortwerk — vocabulaire allemand en répétition espacée

Application de vocabulaire allemand pour francophone (SM-2 d'Anki, trois étapes par carte : Wählen, Umdrehen, Schreiben). Une seule page HTML, sans appel à Claude ni à aucun service payant.

## Structure

- `src/page.html` : squelette de la page (en-tête, onglets, conteneurs), avec `/*@CSS*/` et `/*@JS*/`.
- `src/style.css` : styles (identité visuelle du lot 4 à la fin, thème sombre par défaut).
- `src/js/NN-*.js` : le script, concaténé dans l'ordre des numéros. C'est un seul script global : les fichiers ne sont pas des modules, l'ordre compte.
  `00-donnees` decks et constantes · `01-planification` SM-2 (`schedule`) et ancien FSRS (cartes d'avant) · `02-etat` état, migrations, `dayKey` (la journée commence à 4 h) · `03-persistance-synchro` localStorage, base claude.ai, sauvegarde · `04-file-du-jour` `todayStats`, `buildQueue` · `05-vues-heute` · `06-presse` · `07-tri-zweig` · `08-seance` · `09-lesen` · `10-decks` · `11-ajouter` · `12-demarrage`.
- `data/*.json` : les decks. `python3 -I tools/build_app.py` assemble `src/` + `data/` → `index.html` (page publiée comme Artifact) ; `--app` écrit aussi `app.html` (page sans les decks, ignorée par git).
- `python3 -I tools/build_pwa.py` : version installable dans `docs/` (voir plus bas).

## Tests

```
node --test tests/unit/*.test.mjs                     # planification (SM-2, journée à 4 h, retards, file du jour), sans navigateur, < 1 s
NODE_PATH=$(npm root -g) node tests/run.mjs [filtre]  # parcours dans Chromium (Playwright), faux runtime claude.ai ; ~4 min
python3 -I tests/test_ids.py                          # stabilité des ids de cartes
```

## Historique

Les sections ci-dessous décrivent chaque version telle qu'elle a été livrée. Les fonctions qui appelaient Claude (traduction dans le lecteur, photo d'une page, mots proposés, renouvellement des decks) ont été désactivées en v5 puis retirées du code au lot 6 ; les mots déjà générés (`state.gen`, `p-gen-<deck>`) restent chargés et synchronisés.

## Ce que la v4 ajoute (18/11/2026)

- **Français d'abord** : chaque carte montre le sens français et la phrase allemande où le mot est masqué ; la réponse est le mot allemand (`frFirst`, `maskEx`, réglage `settings.dir` par deck, `"fr"` par défaut). Les ids et l'historique des cartes ne changent pas.
- **Mix quotidien** : 15 mots nouveaux par jour répartis sur tous les decks, Zweig en tête (`SHARE`, `splitGoal`) ; le plafond par le temps devient facultatif (`migrateV4`).
- **Revenir à un chapitre** de Zweig : bouton « Réviser ce chapitre » dans le glossaire (`chapterQueue`).
- **Retirer une carte trop facile** à tout moment (corbeille sur la carte, annulable ; « Réapprendre » dans Decks).
- **Refonte** : palette crème/corail/bleu, Work Sans, barre d'onglets en bas sur téléphone, fiche à retourner d'un toucher, glisser à droite = Su, à gauche = À revoir, trois boutons.
- **Actu du jour** : lien vers la dernière édition de « tagesschau in 100 Sekunden ».
- **Fiche Fresh2Desk** : 60 mots ajoutés à Wirtschaft, 27 à Landwirtschaft (fin de `tools/wirtschaft.txt` et `tools/landwirtschaft.txt`).

## Ce que la v3 ajoute

- **Budget temps** (10 min par défaut) : le nombre de mots nouveaux du jour se déduit du temps disponible une fois les révisions comptées (`dayCap`, `todayStats`). Les réglages par deck servent de maximum et de clé de répartition.
- **Routine du jour** en deux étapes : cartes, puis lecture.
- **Lire** : saisie rapide d'un mot croisé sur papier, photo d'une page transcrite par Claude, texte collé, texte d'entraînement. Dans le lecteur chaque mot est cliquable ; les mots déjà présents dans un deck sont reconnus malgré la flexion (`wordIndex`).
- **Capture** : un mot ajouté depuis une lecture garde sa phrase et sa source, et passe en tête des nouveautés (`state.prio`).
- **Renouvellement** : Claude ajoute 15 mots par thème aux decks Courant, Presse et Landwirtschaft (`generateWords`), en écartant les mots déjà présents.
- Sans Claude (page ouverte hors de claude.ai), tout le reste fonctionne : révisions, glossaire, texte collé, saisie manuelle.

- `tools/extract_book.py livre.epub cand.json` : extrait le vocabulaire d'un EPUB par chapitre (simplemma + wordfreq).
- `tools/zweig_fr_*.txt` : traductions `clé|affichage|français` ; `tools/build_book_deck.py` les fusionne avec l'analyse.
- `tools/{wirtschaft,alltag,journal,literatur}.txt` : decks thématiques `affichage|français|exemple` ; `tools/build_theme_decks.py`.
- `tools/ids.py` : **ids de cartes stables**. Une carte garde son id tant que son texte allemand ne change pas ; insérer, retirer ou réordonner des lignes ne déplace plus l'historique de révision sur un autre mot. Modifier le texte allemand d'une ligne crée une nouvelle carte (l'ancienne est listée comme « retirée » par le script).

Dépendances : `pip install simplemma wordfreq beautifulsoup4 lxml`

## Données utilisateur

Stockées dans `localStorage` (`wortwerk.v1`) et, si l'Artifact a la capacité `db`, dans `data/users/<id>/p-<deck>` et `p-meta`.
La v3 ajoute, sans rien retirer : `p-texts` (index des lectures), `p-tx-<id>` (corps d'un texte), `p-gen-<deck>` (mots générés), `prio` dans `p-meta`, `settings.minutes/budget/v3`, `log[jour].c/.t/.ms` (captures, textes lus, temps passé).
Format rétrocompatible avec la v1 : champs ajoutés `deleted` (pierres tombales des mots perso supprimés), `u` (date de modification d'un mot perso), `settings.boost` (préparation de chapitre du jour), `log[jour].v/.a` (révisions et oublis, pour le taux de rappel).

## v5 (18/11/2026)

- Chapitres numérotés comme dans le livre (chapitre Gutenberg − 1) : on peut revenir au chapitre 1.
- Palette rose, pages allégées, decks affichés en tuiles (tap = session de ce deck).
- Trois niveaux par carte : carte retournée (nouveau), QCM (en apprentissage), saisie du mot (révision).
- Plus aucun appel à Claude (`window.__wortwerkClaude` désactivé) : liens LEO/PONS/Linguee/DWDS, voix de l'appareil.
- Streaks (série, 7 derniers jours, record) à la place des statistiques.
- « La presse du jour » (liens) à la place du texte d'entraînement.
- Objectif 50 cartes/jour = révisions + nouvelles réparties à parts égales entre tous les decks (`migrateV5`).

## v6 (18/11/2026)

- Correctif : les migrations de réglages sont redatées après lecture du serveur (`runMigrations(bump)`), sinon la copie synchronisée, plus récente, les annulait (cas réel : seul Zweig actif, budget temps toujours en marche).
- `migrateV6` : tous les decks actifs, nouvelles à parts égales, objectif ≥ 50.
- Chaque mot passe par trois étapes (`x.lv`) : choisir (QCM) → retourner → écrire ; il n'entre en révision qu'écrit sans faute.
- Révision écrite : sans faute → intervalle FSRS ; une faute (`mid` ou `ko`) → demain, puis l'intervalle regrandit. Intervalle plafonné à 45 jours (`MAX_IVL`).
- Tri d'un chapitre de Zweig (`openTriage`) : je touche les mots connus (retirés, `tri:1`) ; les mots transparents (`guessable`) sont retirés d'office, récupérables.
- Onglet « Actu » en premier, ouvert d'office à la première visite du jour : tagesschau in 100 Sekunden + rubriques politique intérieure du Spiegel, de la Zeit et de la FAZ.

## v7 (18/11/2026)

- Carte retournée : Nochmal → demain, Gewusst → dans 3 jours, Leicht → dans 5 jours (puis étape « écrire »). Avant, tout revenait 1 min après.
- Toute l'interface est en allemand.
- Nachrichten : en-tête dégradé façon une de journal et encart aux couleurs de tagesschau (« in 100 Sekunden »). Pas de photo du jour ni de lecteur vidéo intégré : la page ne peut charger aucun contenu externe sans coût (fetch, CSP).
- Zweig, chapitres 4 à 10 du livre : environ 90 à 115 mots difficiles chacun, saisis dans `tools/zweig_extra.txt` (chapitre Gutenberg|allemand|français|phrase du livre) et fusionnés par `python3 -I tools/add_zweig_extra.py` (idempotent, ids stables). Attention : relancer `build_book_deck.py` réécrit `data/zweig.json` ; relancer ensuite `add_zweig_extra.py`.

## v8 (18/11/2026)

- Choisir (QCM) : mot français + phrase allemande à trou, 4 propositions en allemand. Retourner : mot français + phrase allemande à trou, verso allemand. Aucune étape ne demande de traduire de l’allemand vers le français. Le réglage FR → DE et les cartes inverses sont supprimés.
- Étape « écrire » en allemand sans indice français : phrase allemande à trou, première lettre et nombre de lettres ; on tape la forme de base (avec article pour un nom). Un mot sans phrase où le mot est repéré (~3 %) s'arrête à l'étape « retourner ». Pas de dictée (refusée).

## v9 (18/11/2026)

- Chaque carte du jour, nouvelle ou en révision, passe par Wählen → Umdrehen → Schreiben dans la même séance (`x.lv` + `x.lvDay`).
- Seul Schreiben fixe la date : faute (y compris faute de frappe ou d'article) → demain et retour au début ; sans faute → J+2, J+5, J+10, J+30, puis tous les 30 jours (`LADDER`, `x.step`). Wählen faux → reposé dans la séance ; Umdrehen « Nochmal » → la carte revient dans la séance, sinon → Schreiben. FSRS n'est plus utilisé pour les dates.
- Cartes migrées : le palier de départ est déduit de l'ancien intervalle (`legacyStep`).

## v10 (18/11/2026)

- Dates selon Anki (SM-2, réglages par défaut, constante `ANKI`) appliqué au résultat de Schreiben ; les 3 étapes quotidiennes restent. Apprentissage 1 min / 10 min, passage 1 j (Leicht 4 j), facilité 250 %, Schwer ×1,2 (−15 %), Gut ×facilité, Leicht ×facilité×1,3 (+15 %), faute : −20 %, réapprentissage 10 min puis 1 j. Pas de plafond (36 500 j comme Anki), pas de « fuzz » aléatoire.
- Après une réponse écrite juste : boutons Schwer / Gut / Leicht ; après une faute : Nochmal (avec « Ich hatte recht » pour corriger l'app).
- Objectif par défaut : 30 cartes/jour (migration `v9`, aussi dans la copie synchronisée).

## v12 (09/12/2026) — audit

- Planification : SM-2 d'Anki (`schedule`) ; le code FSRS restant est inactif (anciennes cartes seulement).
- Objectif du jour (`settings.daily`, 30) = révisions + nouvelles ; surplus de révisions en retard proposé ensuite par paquets (`buildQueue({all})`, `extraQueue`).
- `settings.recallFirst` : une révision commence par Schreiben ; Wählen et Umdrehen seulement après une faute.
- Rückgängig fiable avec la synchro (`sync.forget`, `last` rehaussé) ; import : cartes SM-2, objectif et migrations conservés ; chiffres 1-4 sans effet sur un résultat de Wählen ou une faute écrite.
- QCM : leurres de même nature (`wordKind`) et longueur proche. Schwer compte comme réussite dans le taux (`log.a` = Nochmal seulement).
- Séance compacte sur téléphone, Lesen réorganisé (saisie en haut, glossaire 25 mots), interface 100 % allemande.
- `tests/look.mjs <dossier>` : captures iPhone des écrans principaux.


## Lot 1 (données sûres)

- **Sauvegarde v4** : `log` (total, lisible par les anciennes versions) + `logParts` (journal d'avant + un journal par appareil).
- **Zusammenführen** (fusion, comme avant) et **Wiederherstellen** (remplacement complet). Avant de remplacer, l'état courant est téléchargé (`wortwerk-vor-wiederherstellung-*.json`) et copié dans `localStorage["wortwerk.before-restore"]`.
- **Époque** : une restauration date tous les documents qu'elle écrit (`ep`). Un appareil qui lit un document d'époque plus récente repart de zéro et adopte le serveur (sa copie est gardée dans `wortwerk.before-restore`) ; un document d'époque plus ancienne n'est plus fusionné, il est réécrit.
- **Journal par appareil** : `p-logd-<appareil>` (un seul écrivain par document), registre `p-devices`. `state.log` = `logBase` (journal d'avant, dans `p-meta`, fusionné au maximum) + `logMine` + `logDevs`. Par jour et par appareil, la version la plus récente (`u`) l'emporte, ce qui garde Rückgängig.
- **Réglages datés champ par champ** (`settings._t`, sous-champs du type `enabled.zweig`, `__base` = date des champs jamais datés).
- **Délais d'apprentissage** : une carte n'est plus présentée avant son délai ; écran « Kurze Pause » avec « Jetzt weiter ».
- **Aktuell** affiche le même total que Heute.
- Tests : `tests/lot1.test.mjs`.
- Limite connue : un appareil resté sur une version d'avant le lot 1 écrit `p-meta` sans `ep` ; après une restauration, ses écritures sont ignorées puis réécrites. Recharger l'app sur chaque appareil après publication.

## Lot 2 (apprentissage)
- Migration `v13` : révisions en Schreiben d'abord (`recallFirst`), objectif en minutes (`goal:"min"`, `goalMin:10`). Le plan du jour (`dayPlan`) est figé par jour dans `wortwerk.plan`.
- « Fast » : faute de frappe ou umlaut = Gut ; bon mot avec mauvais article = Schwer ; le reste = Nochmal.
- « Schwierige Wörter » (≥ 4 oublis, 20 max) : entraînement qui ne modifie aucune date SM-2.
- Journal par réponse : `state.rl[jour] = [[seconde, carte, étape, note, durée s]]`, 14 jours en local, doc `p-rl-<appareil>-<jour>` sur le serveur.

## Version installable (GitHub Pages)
- `python3 -I tools/build_app.py && python3 -I tools/build_pwa.py` écrit `docs/` : page complète, manifeste, service worker (réseau d'abord, cache hors ligne), icônes.
- GitHub Pages sert `docs/` de la branche `main`. Sur iPhone : Safari › Partager › Sur l'écran d'accueil.
- Hors de claude.ai, pas de base synchronisée : les données restent sur l'appareil. Passage des données : Sicherung exportieren (ancienne app) → Sicherung wiederherstellen (nouvelle).
## Lot 3 (parcours et écrans)
- 4 onglets : Heute, Lesen, Decks, Neu. L'app s'ouvre sur Heute (ou le dernier onglet). Aktuell devient Lesen › Presse (ligne « Presse » sur Heute).
- Heute : un chiffre (minutes ou cartes), un bouton, la progression du jour ; roue dentée → Einstellungen (objectif, Schreiben d'abord, decks actifs, sauvegarde).
- Lesen : volets Buch / Presse / Texte ; chapitre en cours en haut, grille des chapitres repliée.
- Decks : recherche dans tous les decks (DE/FR), bouton « N heute → » par deck, plus de compteurs à zéro.
- Séance : « Zu leicht » sous la carte, appui long ou deuxième appui ; écran de fin (cartes, durée, réussite, demain).
- Captures : `node tests/shots3.mjs <dossier>` (375/390/430 px, clair et sombre).

## Lot 4 (identité visuelle)
- Direction « Rose retenu » : accent #C2185B (clair) / #F27BA6 (sombre), Literata pour l'allemand, Work Sans pour le reste.
- Sombre par défaut ; réglage Darstellung (Hell / Dunkel / System) par appareil (`localStorage["wortwerk.theme"]`).
- `tests/lot4.test.mjs` : contraste WCAG AA vérifié sur 10 écrans, clair et sombre.

## Lot 6 (qualité technique)
- Code mort retiré : appels Claude (désactivés depuis la v5), budget caché, `app.v2.html`, `patch/`. Aucune donnée ni format touché.
- Source découpée dans `src/` (page, styles, 13 fichiers de script) ; `index.html` reconstruit identique à l'octet au moment du découpage.
- Tests rapides de la planification dans `tests/unit/` (Node seul).

## Lot 5 (Fortschritt et Lesen)
- Écran **Fortschritt** (ligne sur Heute) : mots sicher (intervalle ≥ 21 jours, seuil « mûr » d'Anki), im Lernen, aussortiert, noch neu ; réussite de Schreiben en révision sur 7 et 30 jours (`log.v`/`log.a`, « – » sous 10 réponses) ; minutes par jour sur 14 jours (`log.ms`) ; série ; cartes dues sur 7 jours ; progression par deck. Tout est calculé sur les données de l'appareil (`progressStats`, `src/js/05b-fortschritt.js`).
- Lesen › Buch : part du vocabulaire du chapitre en cours déjà apprise, et les 3 mots les plus fréquents du chapitre (`n` = occurrences dans le livre) pas encore vus, avec « Zuerst lernen » (`state.prio`).
- Lecteur : bilan des mots des decks trouvés dans le texte (gelernt / im Lernen / noch nicht) et mots pas encore appris classés par fréquence dans le texte. Les mots absents des decks ne sont pas comptés : l'app ne sait pas si on les connaît.
- Tests : `tests/lot5.test.mjs`, `tests/unit/fortschritt.test.mjs` ; captures `node tests/shots5.mjs <dossier>`.
