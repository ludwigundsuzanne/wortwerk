"""Les ids de cartes doivent survivre à l'édition des fichiers source."""
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent


class StableIds(unittest.TestCase):
    def setUp(self):
        self.tmp = pathlib.Path(tempfile.mkdtemp())
        shutil.copytree(ROOT / "tools", self.tmp / "tools")
        shutil.copytree(ROOT / "data", self.tmp / "data")

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def build(self):
        subprocess.run([sys.executable, "-I", str(self.tmp / "tools" / "build_theme_decks.py")], check=True, capture_output=True)
        return {c["d"]: c["id"] for c in json.loads((self.tmp / "data" / "alltag.json").read_text())["cards"]}

    def test_rebuild_sans_changement_identique(self):
        before = (self.tmp / "data" / "alltag.json").read_text()
        self.build()
        self.assertEqual(before, (self.tmp / "data" / "alltag.json").read_text())

    def test_insertion_et_suppression_gardent_les_ids(self):
        before = self.build()
        src = self.tmp / "tools" / "alltag.txt"
        lines = src.read_text(encoding="utf-8").splitlines()
        removed = next(l for l in lines if l and not l.startswith("#")).split("|")[0].strip()
        body = [l for l in lines if not l.startswith(removed + "|")]
        body.insert(3, "das Neuwort|le mot nouveau|Das ist ein Neuwort.")
        src.write_text("\n".join(body) + "\n", encoding="utf-8")
        after = self.build()
        for d, cid in after.items():
            if d in before:
                self.assertEqual(cid, before[d], d)
        self.assertNotIn(after["das Neuwort"], before.values(), "un id retiré ne doit jamais être réattribué")
        self.assertNotIn(removed, after)


if __name__ == "__main__":
    unittest.main()
