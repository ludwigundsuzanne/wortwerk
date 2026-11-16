"""Fusionne les traductions (clé|affichage|fr) avec l'analyse du livre.

Usage : python3 -I build_book_deck.py candidats.json sortie.json trad1.txt [trad2.txt ...]
        --id zweig --title "Ungeduld des Herzens" --author "Stefan Zweig"
"""
import argparse
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from ids import IdAllocator  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cand")
    ap.add_argument("out")
    ap.add_argument("trads", nargs="+")
    ap.add_argument("--id", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--author", default="")
    a = ap.parse_args()

    cand = json.load(open(a.cand))
    by = {w["lemma"]: w for w in cand["words"]}
    cards, missing, seen = [], [], set()
    ids = IdAllocator(a.id, a.out)  # réutilise les ids du deck existant
    for path in a.trads:
        for line in open(path, encoding="utf-8"):
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            key, disp, fr = (line.split("|") + ["", ""])[:3]
            w = by.get(key)
            if not w:
                missing.append(key)
                continue
            if disp in seen:
                continue
            seen.add(disp)
            cards.append({
                "id": ids.get(disp),
                "d": disp,
                "f": fr,
                "e": w["example"],
                "c": w["first"],
                "n": w["count"],
            })
    cards.sort(key=lambda c: (c["c"], -c["n"]))
    deck = {
        "id": a.id,
        "title": a.title,
        "author": a.author,
        "kind": "book",
        "chapters": len(cand["chapters"]),
        "cards": cards,
    }
    json.dump(deck, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"{len(cards)} cartes ; introuvables : {missing} ; retirées : {ids.dropped()}")


if __name__ == "__main__":
    main()
