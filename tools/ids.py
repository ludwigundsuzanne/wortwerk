"""Identifiants de cartes stables.

L'historique de révision est rattaché à l'id d'une carte. Un id calculé à partir
de la position de la ligne (ancienne méthode) change dès qu'on insère ou retire
une ligne : l'historique passe alors silencieusement sur un autre mot. Ici, une
carte garde l'id qu'elle avait dans le JSON existant (même texte allemand) ;
seules les nouvelles cartes reçoivent un id neuf, jamais réutilisé.
"""
import json
import pathlib
import re


def load_existing(path):
    """Renvoie (texte allemand -> id, plus grand numéro déjà attribué)."""
    p = pathlib.Path(path)
    if not p.exists():
        return {}, -1
    cards = json.loads(p.read_text(encoding="utf-8")).get("cards", [])
    by_d, top = {}, -1
    for c in cards:
        by_d.setdefault(c["d"], c["id"])
        m = re.search(r"-(\d+)$", c["id"])
        if m:
            top = max(top, int(m.group(1)))
    return by_d, top


class IdAllocator:
    def __init__(self, deck_id, existing_json):
        self.deck_id = deck_id
        self.by_d, self.top = load_existing(existing_json)
        self.used = set()

    def get(self, d):
        cid = self.by_d.get(d)
        if cid is None or cid in self.used:
            self.top += 1
            cid = f"{self.deck_id}-{self.top:04d}"
        self.used.add(cid)
        return cid

    def dropped(self):
        """Ids présents dans l'ancien JSON mais plus dans la nouvelle version."""
        return sorted(set(self.by_d.values()) - self.used)
