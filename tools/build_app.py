"""Assemble app.html + data/*.json -> index.html (une seule page publiable)."""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
decks = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted((ROOT / "data").glob("*.json"))}
blob = json.dumps(decks, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
html = (ROOT / "app.html").read_text(encoding="utf-8").replace("/*DECKS*/", blob)
(ROOT / "index.html").write_text(html, encoding="utf-8")
print({k: len(v["cards"]) for k, v in decks.items()}, f"{len(html)/1024:.0f} Ko")
