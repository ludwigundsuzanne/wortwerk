"""Extrait le vocabulaire d'un EPUB allemand, chapitre par chapitre.

Usage : python3 -I extract_book.py livre.epub sortie.json [--zipf-max 4.2] [--top 700]

Pour chaque lemme : nombre d'occurrences, chapitres, chapitre de première
apparition, phrase d'exemple (courte, tirée du livre), fréquence générale
(zipf, wordfreq). Les mots très courants (zipf > zipf-max) sont écartés :
un lecteur avancé les connaît déjà.
"""
import argparse
import json
import re
import sys
import zipfile
from collections import defaultdict

import simplemma
from bs4 import BeautifulSoup
from wordfreq import zipf_frequency

WORD = re.compile(r"[A-Za-zÄÖÜäöüß]+(?:-[A-Za-zÄÖÜäöüß]+)*")
SENT = re.compile(r"(?<=[.!?…»«])\s+(?=[»«A-ZÄÖÜ])")


def chapters(path):
    z = zipfile.ZipFile(path)
    names = sorted(n for n in z.namelist() if re.search(r"chapter-\d+\.xhtml$", n))
    for i, n in enumerate(names, start=1):
        soup = BeautifulSoup(z.read(n), "xml")
        paras = [p.get_text(" ", strip=True) for p in soup.find_all("p")]
        text = "\n".join(p for p in paras if p)
        if len(text) > 200:
            yield i, text


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("epub")
    ap.add_argument("out")
    ap.add_argument("--zipf-max", type=float, default=4.2)
    ap.add_argument("--top", type=int, default=700)
    a = ap.parse_args()

    count = defaultdict(int)
    chaps = defaultdict(set)
    first = {}
    examples = defaultdict(list)
    forms = defaultdict(lambda: defaultdict(int))
    lower_seen = set()
    chap_list = []
    n_chap = 0

    for ci, text in chapters(a.epub):
        n_chap += 1
        chap_list.append(ci)
        for para in text.split("\n"):
            for sent in SENT.split(para):
                toks = WORD.findall(sent)
                for k, tok in enumerate(toks):
                    if len(tok) < 3:
                        continue
                    if tok[0].islower():
                        lower_seen.add(tok.lower())
                    lem = simplemma.lemmatize(tok, lang="de")
                    # simplemma conserve la majuscule des noms ; la clé est le lemme tel quel.
                    key = lem
                    count[key] += 1
                    chaps[key].add(ci)
                    first.setdefault(key, ci)
                    forms[key][tok] += 1
                    if 40 <= len(sent) <= 220 and len(examples[key]) < 3:
                        examples[key].append((ci, sent.strip()))

    rows = []
    for lem, c in count.items():
        z = zipf_frequency(lem, "de")
        # mot capitalisé jamais vu en minuscule et inconnu des fréquences → nom propre probable
        if lem[0].isupper() and z < 1.5 and lem.lower() not in lower_seen:
            continue
        if z > a.zipf_max:
            continue
        if z == 0 and c < 2:
            continue
        rarity = max(0.5, 5.5 - z)
        score = (c ** 0.6) * rarity
        ex = sorted(examples[lem], key=lambda e: len(e[1]))
        rows.append({
            "lemma": lem,
            "count": c,
            "zipf": round(z, 2),
            "first": first[lem],
            "chapters": sorted(chaps[lem]),
            "forms": sorted(forms[lem], key=lambda f: -forms[lem][f])[:3],
            "example": ex[0][1] if ex else "",
            "exChapter": ex[0][0] if ex else first[lem],
            "score": round(score, 3),
        })
    rows.sort(key=lambda r: -r["score"])
    rows = rows[: a.top]
    rows.sort(key=lambda r: (r["first"], -r["score"]))
    json.dump({"chapters": chap_list, "words": rows}, open(a.out, "w"), ensure_ascii=False, indent=0)
    print(f"{n_chap} chapitres, {len(count)} lemmes, {len(rows)} retenus", file=sys.stderr)


if __name__ == "__main__":
    main()
