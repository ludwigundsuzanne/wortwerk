"""Ajoute au deck Zweig les mots rédigés à la main (tools/zweig_extra.txt).

Format d'une ligne : chapitreGutenberg|allemand|français|phrase exacte du livre.
Idempotent : un mot déjà présent dans le deck (même forme de base) est ignoré.
Usage : python3 -I tools/add_zweig_extra.py
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from ids import IdAllocator  # noqa: E402

DECK = ROOT / "data" / "zweig.json"
EXTRA = ROOT / "tools" / "zweig_extra.txt"


def core(d):
    s = d.lower().split(",")[0].strip()
    s = re.sub(r"^(der|die|das|sich)\s+", "", s)
    return s


def main():
    deck = json.loads(DECK.read_text(encoding="utf-8"))
    ids = IdAllocator("zweig", DECK)
    for c in deck["cards"]:
        ids.get(c["d"])  # réserve les ids existants
    seen = {core(c["d"]) for c in deck["cards"]}
    added, skipped = {}, []
    for line in EXTRA.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        ch, d, f, e = line.split("|", 3)
        k = core(d)
        if k in seen:
            skipped.append(d)
            continue
        seen.add(k)
        deck["cards"].append({"id": ids.get(d), "d": d, "f": f, "e": e, "c": int(ch), "n": 1})
        added[int(ch)] = added.get(int(ch), 0) + 1
    deck["cards"].sort(key=lambda c: (c["c"], -c["n"]))
    DECK.write_text(json.dumps(deck, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("ajoutés par chapitre Gutenberg :", dict(sorted(added.items())))
    print(f"déjà présents ({len(skipped)}) :", ", ".join(skipped))


if __name__ == "__main__":
    main()
