"""Build or verify a schedule-only edition of the three-film example (stdlib)."""
import argparse
from fractions import Fraction
from html import escape
from io import BytesIO
import json
from pathlib import Path
import re
import runpy
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent
RENDER = runpy.run_path(str(ROOT.parents[1] / "skills/yuan-ui-design/scripts/render-silent-programme.py"))
WECHAT = runpy.run_path(str(ROOT / "wechat/scripts/sync_programme.py"))
TEXT = "{http://schemas.openxmlformats.org/drawingml/2006/main}t"
ZOOM = 104  # centered portrait image width as a percentage of the clipping frame


def check_crop(region, dimensions, zoom=ZOOM):
    """Project the centered, contained bitmap into a 4:5 frame before clipping."""
    w, h = dimensions["width"], dimensions["height"]
    if any(type(v) is not int or v <= 0 for v in (w, h, zoom)):
        raise ValueError("Invalid source or viewport size")
    scale = min(Fraction(4 * zoom, 100 * w), Fraction(5, h))
    for axis, length, size, frame in (("x", "width", w, 4), ("y", "height", h, 5)):
        start, extent = (region[k] for k in (axis, length))
        if any(type(v) not in (float, int) for v in (start, extent)):
            raise ValueError("Invalid protected coordinates")
        start, extent = Fraction(str(start)), Fraction(str(extent))
        offset = (frame - size * scale) / 2
        if (start < 0 or extent <= 0 or start + extent > 1 or
                offset + size * scale * start < 0 or
                offset + size * scale * (start + extent) > frame):
            raise ValueError(f"Protected region outside portrait on {axis}")


def schedule(data):
    films = data["films"]
    if [film["id"] for film in films] != ["garden", "moon", "train"]:
        raise ValueError("The fixed deck requires garden, moon and train in order")
    for film in films:
        if film["image"] != f"assets/{film['id']}.jpg" or film["composition"]["fit"] != "contain":
            raise ValueError("Expected the original still and contain placement")
        if not all(re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", film[k]) for k in ("time", "end")) or film["time"] >= film["end"]:
            raise ValueError("Invalid screening time")
        venue = film.get("venue", data["venue"])
        if not isinstance(venue, str) or not venue.strip() or not venue.isprintable():
            raise ValueError("Invalid screening venue")
        sidecar = ROOT / (film["image"] + ".provenance.json")
        if sidecar.is_symlink() or sidecar.resolve() != sidecar:
            raise ValueError("Linked provenance")
        meta = json.loads(sidecar.read_text(encoding="utf-8"))
        check_crop(film["composition"]["protectedRegion"], meta["asset"]["dimensions"])


def slot(data, film):
    return f"{film['time']}–{film['end']} · {film.get('venue', data['venue'])}"


def slides(data):
    """Retain the checked-in PowerPoint layout, pictures, masters and attribution."""
    output = BytesIO()
    with ZipFile(ROOT / "output/programme.pptx") as template, ZipFile(output, "w") as deck:
        changes = {"ppt/slides/slide1.xml": None}
        for index, film in enumerate(data["films"], 2):
            changes[f"ppt/slides/slide{index}.xml"] = film
        expected_times = {name: [f["time"], f["end"]] for name, f in changes.items() if f is not None}
        for name in sorted(template.namelist()):
            part = template.read(name)
            if name in changes:
                film = changes.pop(name)
                root = ET.fromstring(part)
                runs = list(root.iter(TEXT))
                if film is None:
                    if runs[1].text != data["title"]:
                        raise ValueError("Unexpected cover")
                    runs[3].text = data["date"]
                    runs[4].text = RENDER["event_venue"](data)
                else:
                    if runs[1].text != film["title"] or not re.match(r"^\d\d:\d\d–\d\d:\d\d", runs[0].text):
                        raise ValueError("Unexpected screening slide")
                    runs[0].text = f"{slot(data, film)}  /  {film['year']}"
                part = ET.tostring(root, encoding="utf-8", xml_declaration=True)
            if re.fullmatch(r"ppt/slides/slide\d+\.xml", name):
                times = re.findall(r"\b[0-2]\d:[0-5]\d\b", " ".join(ET.fromstring(part).itertext()))
                if times != expected_times.get(name, []):
                    raise ValueError(f"Unexpected showtimes in {name}")
            info = ZipInfo(name)
            info.create_system = 3
            deck.writestr(info, part)
        if changes:
            raise ValueError("Incomplete slide template")
    return output.getvalue()


def poster(data, row):
    film = row["film"]
    src = RENDER["image_data"](row["image"])
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500" viewBox="0 0 1200 1500">
<title>{escape(film['title'])} · {escape(slot(data, film))}</title>
<desc>{escape(film['alt'])} · {escape(row['attribution'])} · {escape(row['page'] or '')}</desc>
<rect width="1200" height="1500" fill="#f4f0e7"/>
<g font-family="serif" fill="#172018">
<text x="72" y="110" font-size="34">{escape(data['title'])}　/　{escape(data['date'])}　·　虚构策展示例</text>
<text x="72" y="274" font-size="108">{escape(film['title'])}</text>
<image href="{src}" x="72" y="330" width="1056" height="710" preserveAspectRatio="xMidYMid meet"/>
<text x="72" y="1160" font-size="54" fill="#a33321">{escape(slot(data, film))}</text>
<text x="72" y="1260" font-size="36">{escape(film['caption'])}</text>
<text x="72" y="1410" font-size="26">{escape(row['author'] or '')} · {escape(row['license'] or '')}</text>
</g></svg>"""


def compile_edition(data):
    schedule(data)
    rows = RENDER["credits"](data, ROOT)
    result = {"programme.pptx": slides(data),
              "wechat/data/programme.js": WECHAT["programme_js"](data, ROOT).encode()}
    for page in ("programme", "mobile"):
        result[page + ".html"] = RENDER["programme_html"](
            data, ROOT, rows, mobile=page == "mobile", zoom=ZOOM).encode()
    for row in rows:
        result[f"social-{row['film']['id']}.svg"] = poster(data, row).encode()
    return result


def verify(destination, expected):
    if destination.is_symlink() or not destination.is_dir():
        raise ValueError("Expected an edition directory")
    found = set()
    for path in destination.rglob("*"):
        if path.is_symlink():
            raise ValueError("Linked output")
        if not path.is_dir():
            found.add(path.relative_to(destination).as_posix())
    if found != set(expected):
        raise ValueError(f"Unexpected or missing output: {sorted(found ^ set(expected))}")
    for name, content in expected.items():
        if (destination / name).read_bytes() != content:
            raise ValueError(f"Stale edition: {name}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=ROOT / "programme.json")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--check", action="store_true", help="Verify an existing edition without writing")
    args = parser.parse_args()
    expected = compile_edition(json.loads(args.data.read_text(encoding="utf-8")))
    if not args.check:
        args.out.mkdir(parents=True, exist_ok=False)
        for name, content in expected.items():
            target = args.out / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
    verify(args.out, expected)
    print(f"PASS programme edition: {len(expected)} files, 3 screenings")


if __name__ == "__main__":
    main()
