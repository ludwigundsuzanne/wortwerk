"""Assemble src/ + data/*.json -> index.html (une seule page publiable).

src/page.html : squelette (en-tête, onglets, conteneurs) avec /*@CSS*/ et /*@JS*/.
src/style.css : tous les styles. src/js/NN-*.js : le script, concaténé dans l'ordre des numéros
(un seul script global : l'ordre compte, les fichiers ne sont pas des modules).
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"


def assemble():
    page = (SRC / "page.html").read_text(encoding="utf-8")
    css = (SRC / "style.css").read_text(encoding="utf-8")
    js = "\n".join(p.read_text(encoding="utf-8") for p in sorted((SRC / "js").glob("*.js")))
    assert page.count("/*@CSS*/") == 1 and page.count("/*@JS*/") == 1
    return page.replace("/*@CSS*/", css).replace("/*@JS*/", js)


decks = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted((ROOT / "data").glob("*.json"))}
blob = json.dumps(decks, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
app = assemble()
if "--app" in sys.argv:  # page sans données, pour lire ou comparer
    (ROOT / "app.html").write_text(app, encoding="utf-8")
html = app.replace("/*DECKS*/", blob)
(ROOT / "index.html").write_text(html, encoding="utf-8")
print({k: len(v["cards"]) for k, v in decks.items()}, f"{len(html)/1024:.0f} Ko")
