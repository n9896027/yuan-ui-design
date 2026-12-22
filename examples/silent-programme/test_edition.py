"""Check actual emitted media, including stale-but-otherwise-valid editions."""
from copy import deepcopy
from html.parser import HTMLParser
from io import BytesIO
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import edition


class Slots(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.slots = {}
        self.active = False
        self.feed(page.decode())

    def handle_starttag(self, tag, attributes):
        if tag == "article":
            self.key = dict(attributes)["data-film-id"]
            self.slots.setdefault(self.key, [])
        if tag == "p":
            self.active = dict(attributes).get("class") == "slot"

    def handle_endtag(self, tag):
        if tag == "p":
            self.active = False

    def handle_data(self, data):
        if self.active:
            self.slots[self.key].append(data)


class EditionTests(unittest.TestCase):
    def setUp(self):
        self.original = json.loads((edition.ROOT / "programme.json").read_text(encoding="utf-8"))
        self.original["films"][1]["venue"] = "旧厅"
        self.data = deepcopy(self.original)
        self.data["films"][1].update(time="14:32", end="15:07", venue="东厅")
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.source = Path(temp.name) / "source.json"
        self.out = Path(temp.name) / "edition"

    def invoke(self, *args, success=True):
        self.source.write_text(json.dumps(self.data), encoding="utf-8")
        result = subprocess.run([sys.executable, "-I", "-S", edition.__file__, "--data", self.source,
                                 "--out", self.out, *args], text=True, capture_output=True)
        self.assertEqual(result.returncode == 0, success, result.stderr)
        return result.stderr

    def test_single_change_across_all_media(self):
        files = edition.compile_edition(self.data)
        expected = {f["id"]: [f"{f['time']}–{f['end']} · {f.get('venue', self.data['venue'])}"]
                    for f in self.data["films"]}
        self.assertEqual(len(expected), 3)
        for page in ("programme.html", "mobile.html"):
            self.assertEqual(Slots(files[page]).slots, expected)
        texts = [v.decode() for k, v in files.items() if k != "programme.pptx"]
        with ZipFile(BytesIO(files["programme.pptx"])) as deck:
            for name in deck.namelist():
                if name.endswith(".xml"):
                    texts.append("".join(ET.fromstring(deck.read(name)).itertext()))
            for index, film in enumerate(self.data["films"], 2):
                slide = ET.fromstring(deck.read(f"ppt/slides/slide{index}.xml"))
                runs = [t.text for t in slide.iter(edition.TEXT)]
                self.assertIn(film["title"], runs)
                self.assertEqual(runs[0], expected[film["id"]][0] + "  /  " + str(film["year"]))
                poster = ET.fromstring(files["social-" + film["id"] + ".svg"])
                self.assertEqual(poster.get("viewBox"), "0 0 1200 1500")
                self.assertIn(expected[film["id"]][0], [e.text for e in poster.findall(".//{*}text")])
        native = json.loads(files["wechat/data/programme.js"].decode().split("module.exports = ")[1].rstrip(";\n"))
        for film in native["films"]:
            self.assertIn("mobile", film.pop("delivery"))
        self.assertEqual(native, self.data)
        for old in ("14:30", "15:05", "旧厅"):
            self.assertNotIn(old, "".join(texts))

    def test_stdlib_output_is_reproducible(self):
        self.invoke()
        self.invoke("--check")
        self.assertEqual(edition.compile_edition(self.data),
                         {p.relative_to(self.out).as_posix(): p.read_bytes()
                          for p in self.out.rglob("*") if p.is_file()})

    def test_each_stale_medium_fails_read_only_check(self):
        self.invoke()
        old = edition.compile_edition(self.original)
        changed = [k for k, content in old.items() if content != (self.out / k).read_bytes()]
        self.assertEqual(sorted(changed), ["mobile.html", "programme.html", "programme.pptx",
                                           "social-moon.svg", "wechat/data/programme.js"])
        for name in changed:
            path = self.out / name
            current = path.read_bytes()
            path.write_bytes(old[name])
            self.assertIn(name, self.invoke("--check", success=False))
            self.assertEqual(path.read_bytes(), old[name])
            path.write_bytes(current)

    def test_residue_missing_and_overwrite(self):
        self.invoke()
        self.invoke(success=False)
        extra = self.out / "social-old.svg"
        extra.write_text("14:30", encoding="utf-8")
        self.assertIn(extra.name, self.invoke("--check", success=False))
        extra.unlink()
        mobile = self.out / "mobile.html"
        with mobile.open("a", encoding="utf-8") as page:
            page.write("<p>14:30–15:05 · 旧厅</p>")
        self.assertIn(mobile.name, self.invoke("--check", success=False))
        mobile.unlink()
        self.assertIn("mobile.html", self.invoke("--check", success=False))

    def test_protected_edges(self):
        size = {"width": 960, "height": 721}
        region = dict(x=0.1, y=0, width=0.8, height=1)
        edition.check_crop(region, size, 125)
        for patch in ({"x": 0.099999}, {"width": 0.800001}, {"height": 1.1},
                      {"y": -0.01}, {"width": False}, {"height": 0}, {"x": float("nan")}):
            with self.assertRaises(ValueError):
                edition.check_crop({**region, **patch}, size, 125)

    def test_clipped_source_exits_before_write(self):
        self.data["films"][0]["composition"]["protectedRegion"]["x"] = 0
        self.assertIn("outside portrait", self.invoke(success=False))
        self.assertFalse(self.out.exists())

    def test_invalid_schedule_rejected(self):
        for patch in ({"time": "15:08"}, {"time": "24:00"}, {"venue": " "}, {"id": "train"},
                      {"image": "../other.jpg"}):
            data = deepcopy(self.data)
            data["films"][1].update(patch)
            with self.assertRaises(ValueError):
                edition.compile_edition(data)
        with self.assertRaises(ValueError):
            edition.compile_edition({**self.data, "films": []})


if __name__ == "__main__":
    unittest.main()
