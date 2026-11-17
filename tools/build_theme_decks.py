"""Convertit les decks thématiques (affichage|fr|exemple) en JSON."""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from ids import IdAllocator  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
DECKS = [
    ("wirtschaft", "Wirtschaft", "Entreprise, finance, réunions"),
    ("alltag", "Alltag", "Allemand du quotidien, expressions"),
    ("journal", "Journal", "Langue de la presse"),
    ("literatur", "Literatur", "Bagage du lecteur : parole, regard, émotions"),
    ("landwirtschaft", "Landwirtschaft", "Exploitation, cultures, élevage, politique agricole"),
]

for deck_id, title, sub in DECKS:
    cards, seen = [], set()
    out_path = ROOT / "data" / f"{deck_id}.json"
    ids = IdAllocator(deck_id, out_path)
    for line in (ROOT / "tools" / f"{deck_id}.txt").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        d, f, e = [x.strip() for x in (line.split("|") + ["", ""])[:3]]
        if not d or d in seen:
            continue
        seen.add(d)
        cards.append({"id": ids.get(d), "d": d, "f": f, "e": e})
    out = {"id": deck_id, "title": title, "sub": sub, "kind": "theme", "cards": cards}
    out_path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    gone = ids.dropped()
    print(deck_id, len(cards), f"(retirées : {', '.join(gone)})" if gone else "")
